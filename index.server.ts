import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import { errorMessage } from "./server/files.ts";
import { createPreviewHandler } from "./server/preview.ts";
import { RuleStore } from "./server/rule-store.ts";
import { keySchema, mutationSchema, type RulesSnapshot } from "./shared/rules.ts";
import { inspectRule, previewSettings, previewWork, saveRule, watchRules } from "./shared/rpc.ts";

export default function contribute(server: PluginServerContext) {
  const directory = resolve(process.env.PASEO_HOME ?? join(homedir(), ".paseo"), "paseo-visualize");
  const store = new RuleStore(directory);
  const policy = server.registerSettings(previewSettings);
  const observers = new Set<() => void>();
  const stopPolicy = policy.subscribe(() => {
    for (const update of observers) update();
  });

  async function snapshot(): Promise<RulesSnapshot> {
    await store.ready;
    return store.snapshot((await policy.read()).revision);
  }

  server.handle(inspectRule, (input) => store.inspect(input));
  server.handle(saveRule, async (input) => {
    await store.change(input);
    return snapshot();
  });
  server.handle(previewWork, createPreviewHandler(store, policy));

  server.handle(watchRules, (_input, { push, signal }) => {
    let requested = false;
    let sending = false;
    function publish() {
      requested = true;
      if (sending || signal.aborted) return;
      sending = true;
      void (async () => {
        try {
          while (requested && !signal.aborted) {
            requested = false;
            await push(await snapshot());
          }
        } finally {
          sending = false;
        }
      })().catch((error: unknown) => {
        if (!signal.aborted) console.error("[Paseo Visualize]", errorMessage(error));
      });
    }
    const stopWatching = store.subscribe(publish);
    observers.add(publish);
    signal.addEventListener("abort", () => {
      stopWatching();
      observers.delete(publish);
    }, { once: true });
    publish();
  });

  const listRules = defineAgentTool({
    name: "visualize_rules",
    title: "Read Paseo Visualize rules",
    description: "List renderer rules, revision and daemon rules directory. Supply rule to read the exact settings and HTML of one renderer.",
    input: z.object({ rule: keySchema.optional() }),
    async execute({ rule }) {
      const result = rule ? await store.inspect(rule) : await snapshot();
      return { text: JSON.stringify(result), structuredContent: result };
    },
  });

  const changeRule = defineAgentTool({
    name: "visualize_save_rule",
    title: "Edit a Paseo Visualize rule",
    description: [
      "Save or remove a renderer rule shared by all workspaces on this daemon. First obtain the revision using visualize_rules.",
      "When editing, set change.previous to the existing rule's syntax and name. Omit it when adding a new rule.",
      "For a new HTML renderer provide a single self-contained HTML fragment or document in rule.html.",
      "Its script reads window.paseoVisualize.payload. A fence receives its body as a string; a Codex block receives JSON.",
      "Use renderer=file on a Codex rule that references a local HTML file using the path field.",
    ].join(" "),
    input: mutationSchema,
    async execute(input) {
      try {
        await store.change(input);
        const result = await snapshot();
        return { text: JSON.stringify({ revision: result.revision, rules: result.rules }), structuredContent: result };
      } catch (error) {
        return { isError: true, text: errorMessage(error) };
      }
    },
  });

  const stopTools = server.addHook("agent.open.before", async ({ request }) => ({
    ...request, tools: [...request.tools, listRules, changeRule],
  }));

  void store.ready.catch((error: unknown) => console.error("[Paseo Visualize]", errorMessage(error)));
  return () => { stopTools(); stopPolicy(); store.close(); };
}
