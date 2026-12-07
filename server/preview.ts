import { createHash } from "node:crypto";
import { access, constants, mkdir, realpath, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import type { RpcInput, RpcOutput } from "@getpaseo/plugin";
import type { PluginHandlerContext, PluginSettings } from "@getpaseo/plugin/server";
import { previewDocument } from "../shared/html.ts";
import { fileReferenceSchema } from "../shared/rules.ts";
import { previewSettings, previewWork } from "../shared/rpc.ts";
import { errorCode, errorMessage, isWithin, previewByteLimit, writeAtomic } from "./files.ts";
import type { RuleStore } from "./rule-store.ts";

type Input = RpcInput<typeof previewWork>;
type Result = RpcOutput<typeof previewWork>;
type FilePolicy = PluginSettings<typeof previewSettings.schema>;

async function directoryPaths(directories: string[]): Promise<string[]> {
  const resolved = await Promise.all(directories.filter(isAbsolute).map(async (directory) => {
    try {
      const path = await realpath(directory);
      return (await stat(path)).isDirectory() ? path : null;
    } catch {
      return null;
    }
  }));
  return resolved.filter((path): path is string => path !== null);
}

export async function checkReferencedHtml(file: string, directories: string[]): Promise<Result> {
  try {
    if (!isAbsolute(file) || !/\.html?$/i.test(file)) {
      return { status: "error", message: "链接须指向 daemon 上的 HTML 文件" };
    }
    const path = await realpath(file);
    const roots = await directoryPaths(directories);
    if (!roots.some((root) => isWithin(root, path))) return { status: "outside" };
    if (!/\.html?$/i.test(path)) return { status: "error", message: "链接目标须为 HTML 文件" };
    const info = await stat(path);
    if (!info.isFile()) return { status: "error", message: "目标不是普通文件" };
    if (info.size > previewByteLimit) return { status: "error", message: "文件超过预览大小上限" };
    await access(path, constants.R_OK);
    return { status: "file", path: file };
  } catch (error) {
    switch (errorCode(error)) {
      case "ENOENT": case "ENOTDIR":
        return { status: "error", message: "daemon 上找不到文件" };
      case "EPERM": case "EACCES":
        return { status: "error", message: "daemon 无法读取此文件" };
      default:
        return { status: "error", message: errorMessage(error) };
    }
  }
}

export function createPreviewHandler(store: RuleStore, policy: FilePolicy) {
  return async (input: Input, { paseo }: PluginHandlerContext): Promise<Result> => {
    await store.ready;
    const entry = store.get(input.rule);
    if (!entry || !entry.rule.enabled || entry.version !== input.version) {
      return { status: "error", message: "渲染规则有更新，请重试" };
    }

    if (entry.rule.renderer.type === "file") {
      const reference = fileReferenceSchema.safeParse(input.payload);
      if (!reference.success) return { status: "error", message: "visualize 引用无效" };
      const agent = (await paseo.agents.ref(input.agentId).refresh())?.agent;
      if (!agent) return { status: "error", message: "找不到这条消息的 Agent" };
      const workspace = agent.workspaceId ? await paseo.workspaces.ref(agent.workspaceId).refresh() : null;
      const settings = await policy.read();
      const directories = settings.status === "ready" ? settings.values.directories : [];
      const result = await checkReferencedHtml(reference.data.path, [
        ...(workspace ? [workspace.workspaceDirectory] : []),
        ...directories,
      ]);
      // Ignore an in-flight result if the configured directories changed during the check.
      if ((await policy.read()).revision !== settings.revision) {
        return { status: "error", message: "读取范围有更新，请重试" };
      }
      return result;
    }

    if (entry.html === undefined) return { status: "error", message: "组件源码缺失" };
    const html = previewDocument(entry.html, {
      syntax: entry.rule.syntax, name: entry.rule.name, payload: input.payload,
    });
    if (Buffer.byteLength(html) > previewByteLimit) return { status: "error", message: "生成的预览超过大小上限" };
    const directory = join(store.directory, "previews");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const digest = createHash("sha256").update(input.agentId + "\n" + html).digest("hex");
    const file = join(directory, entry.rule.name.replace(/[^a-z0-9_-]/gi, "-") + "-" + digest + ".html");
    if (!(await stat(file).then((value) => value.isFile(), () => false))) await writeAtomic(file, html);
    return { status: "file", path: file };
  };
}
