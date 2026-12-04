import { createHash, randomUUID } from "node:crypto";
import { watch, type FSWatcher } from "node:fs";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  configSchema, initialConfig, ruleKey, sourceSchema,
  type Config, type Mutation, type Rule, type RuleKey, type RulesSnapshot,
} from "../shared/rules.ts";
import { errorCode, errorMessage, isWithin, previewByteLimit, readText, writeAtomic } from "./files.ts";

interface Resolved {
  config: Config;
  sources: ReadonlyMap<string, string>;
  revision: string;
  rules: RulesSnapshot["rules"];
}

function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function resolveRules(config: Config, sources: ReadonlyMap<string, string>): Resolved {
  const rules = config.rules.map((rule) => ({
    rule,
    version: digest([rule, rule.renderer.type === "html" ? sources.get(rule.renderer.component) : null]),
  }));
  return { config, sources, rules, revision: digest(rules) };
}

function invalidSummary(error: unknown): string {
  return "规则文件未生效。 " + errorMessage(error);
}

export class RuleStore {
  readonly ready: Promise<void>;
  readonly manifest: string;
  readonly components: string;
  readonly directory: string;
  private readonly lastGood: string;
  private readonly listeners = new Set<() => void>();
  private readonly watchers: FSWatcher[] = [];
  private resolved = resolveRules(initialConfig, new Map());
  private issue: string | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;

  constructor(directory: string) {
    this.directory = directory;
    this.manifest = join(directory, "rules.json");
    this.components = join(directory, "components");
    this.lastGood = join(directory, ".last-good.json");
    this.ready = this.initialize();
  }

  private async initialize() {
    await mkdir(this.components, { recursive: true, mode: 0o700 });
    const backup = await this.loadBackup();
    if (backup) {
      this.resolved = backup;
    } else {
      await writeFile(this.manifest, this.serialize(initialConfig), { flag: "wx", mode: 0o600 }).catch((error: unknown) => {
        if (errorCode(error) !== "EEXIST") throw error;
      });
    }
    if (this.closed) return;
    this.watchDirectory(this.directory, (name) => name === null || name === "rules.json" || name === "components");
    this.watchDirectory(this.components, (name) => name === null || /\.html?$/i.test(name));
    await this.refresh();
  }

  private watchDirectory(directory: string, relevant: (name: string | null) => boolean) {
    const watcher = watch(directory, (_event, name) => {
      if (!this.closed && relevant(name)) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.run(() => this.refresh()).catch(console.error), 120);
      }
    });
    watcher.on("error", (error) => {
      if (!this.closed) console.error("[Paseo Visualize] watch", errorMessage(error));
    });
    this.watchers.push(watcher);
  }

  private async loadBackup(): Promise<Resolved | null> {
    try {
      const saved = JSON.parse(await readFile(this.lastGood, "utf8"));
      const config = configSchema.parse(saved.config);
      const entries = new Map<string, string>();
      for (const { renderer } of config.rules) {
        if (renderer.type === "html") entries.set(renderer.component, sourceSchema.parse(saved.sources[renderer.component]));
      }
      return resolveRules(config, entries);
    } catch (error) {
      if (errorCode(error) !== "ENOENT") console.warn("[Paseo Visualize] last valid rules", errorMessage(error));
      return null;
    }
  }

  private async readConfig(): Promise<Resolved> {
    const content = await readFile(this.manifest, "utf8");
    const config = configSchema.parse(JSON.parse(content));
    const sources = new Map<string, string>();
    const root = await realpath(this.components);
    if (!isWithin(await realpath(this.directory), root)) throw new Error("组件目录必须位于插件配置目录内");
    for (const { renderer } of config.rules) {
      if (renderer.type !== "html" || sources.has(renderer.component)) continue;
      const path = await realpath(join(root, renderer.component));
      if (!isWithin(root, path)) throw new Error("组件文件超出组件目录");
      sources.set(renderer.component, sourceSchema.parse(await readText(path)));
    }
    if (content !== await readFile(this.manifest, "utf8")) throw new Error("读取期间规则文件发生变化");
    return resolveRules(config, sources);
  }

  private async publish(next: Resolved) {
    const changed = next.revision !== this.resolved.revision;
    if (changed || this.issue !== null) {
      await writeAtomic(this.lastGood, JSON.stringify({ config: next.config, sources: Object.fromEntries(next.sources) }));
    }
    const recovered = this.issue !== null;
    this.resolved = next;
    this.issue = null;
    if (changed || recovered) this.notify();
  }

  private async refresh() {
    try {
      await this.publish(await this.readConfig());
    } catch (error) {
      const issue = invalidSummary(error);
      if (this.issue !== issue) {
        this.issue = issue;
        this.notify();
      }
    }
  }

  private run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      await this.ready;
      return operation();
    });
    this.queue = result.catch(() => {});
    return result;
  }

  private serialize(config: Config): string {
    return JSON.stringify(config, null, 2) + "\n";
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  snapshot(filePolicyRevision: string): RulesSnapshot {
    return {
      revision: this.resolved.revision, filePolicyRevision,
      rules: this.resolved.rules, directory: this.directory, issue: this.issue,
    };
  }

  get(key: RuleKey) {
    const entry = this.resolved.rules.find(({ rule }) => ruleKey(rule) === ruleKey(key));
    if (!entry) return undefined;
    const html = entry.rule.renderer.type === "html" ? this.resolved.sources.get(entry.rule.renderer.component) : undefined;
    return { ...entry, html };
  }

  async inspect(key: RuleKey) {
    return this.run(async () => {
      await this.refresh();
      const entry = this.get(key);
      if (!entry) throw new Error("规则已不存在，请刷新列表");
      return { rule: entry.rule, html: entry.html, revision: this.resolved.revision };
    });
  }

  async change(input: Mutation) {
    return this.run(async () => {
      await this.refresh();
      if (this.issue) throw new Error(this.issue);
      if (input.revision !== this.resolved.revision) throw new Error("规则已更新。请重新读取后保存");
      const rules = [...this.resolved.config.rules];
      const change = input.change;
      if (change.type === "remove") {
        const index = rules.findIndex((rule) => ruleKey(rule) === ruleKey(change.rule));
        if (index < 0) throw new Error("规则已不存在，请刷新列表");
        rules.splice(index, 1);
      } else {
        const prior = change.previous ? this.get(change.previous) : undefined;
        if (change.previous && !prior) throw new Error("规则已不存在，请刷新列表");
        const index = prior ? rules.indexOf(prior.rule) : -1;
        if (rules.some((rule, i) => i !== index && ruleKey(rule) === ruleKey(change.rule))) {
          throw new Error("这个类型和名称已有渲染规则");
        }
        const draft = change.rule;
        const renderer = draft.renderer === "file"
          ? { type: "file" as const }
          : { type: "html" as const, component: await this.saveComponent(draft.html, prior?.rule) };
        const next: Rule = { syntax: draft.syntax, name: draft.name, enabled: draft.enabled, renderer };
        if (index < 0) rules.push(next);
        else rules[index] = next;
      }
      const config = configSchema.parse({ version: 1, rules });
      if ((await this.readConfig()).revision !== input.revision) throw new Error("规则文件已在外部更改。请重新读取后保存");
      await writeAtomic(this.manifest, this.serialize(config));
      await this.refresh();
      if (this.issue) throw new Error(this.issue);
    });
  }

  private async saveComponent(html: string | undefined, prior: Rule | undefined): Promise<string> {
    const previous = prior?.renderer.type === "html" ? prior.renderer.component : undefined;
    if (previous && (html === undefined || this.resolved.sources.get(previous) === html)) return previous;
    const source = sourceSchema.parse(html);
    if (Buffer.byteLength(source) > previewByteLimit) throw new Error("组件超过预览大小上限");
    const file = "component-" + randomUUID() + ".html";
    await writeAtomic(join(this.components, file), source);
    return file;
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    for (const watcher of this.watchers) watcher.close();
    this.listeners.clear();
  }
}
