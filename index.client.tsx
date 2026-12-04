import type { PluginClientContext } from "@getpaseo/plugin/client";
import { VisualizeSettings, type RulesReplica } from "./client/settings.tsx";
import { MarkdownSegment, VisualizeBlock } from "./client/timeline.tsx";
import { type RulesSnapshot } from "./shared/rules.ts";
import { watchRules } from "./shared/rpc.ts";
import { blockDataSchema, blockKind, createTransform, textDataSchema, textKind } from "./shared/timeline.ts";

// Paseo added this public file-target API in 0.19. The earlier client can open a Markdown file link.
type WorkspaceLayout = {
  workspaceLayout?(workspaceId: string): { open(target: { panelId: "paseo/file"; params: { path: string } }): unknown };
};

export default function contribute(client: PluginClientContext) {
  let snapshot: RulesSnapshot | null = null;
  let removeTransform: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const replica: RulesReplica = {
    getSnapshot: () => snapshot,
    subscribe(callback) {
      listeners.add(callback);
      return () => { listeners.delete(callback); };
    },
  };
  const layout = client as PluginClientContext & WorkspaceLayout;
  const openFile = layout.workspaceLayout ? (workspaceId: string, path: string) => {
    layout.workspaceLayout?.(workspaceId).open({ panelId: "paseo/file", params: { path } });
  } : undefined;

  const removeSettings = client.addSettingsScreen({
    id: "rules", title: "Paseo Visualize", icon: "PanelsTopLeft",
    Component: (props) => <VisualizeSettings {...props} replica={replica} />,
  });
  const removeMarkdown = client.addTimelineRenderer({
    kind: textKind, version: 1, schema: textDataSchema, Component: MarkdownSegment,
  });
  const removeBlock = client.addTimelineRenderer({
    kind: blockKind, version: 1, schema: blockDataSchema,
    Component: (props) => <VisualizeBlock {...props} openFile={openFile} />,
  });
  function applySnapshot(next: RulesSnapshot) {
    const changed = !snapshot || snapshot.revision !== next.revision || snapshot.filePolicyRevision !== next.filePolicyRevision;
    snapshot = next;
    if (changed) {
      removeTransform?.();
      removeTransform = client.addTimelineTransformer({
        id: "visualize-named-blocks",
        query: { itemType: "assistant_message" },
        transform: createTransform(next.rules, next.filePolicyRevision),
      });
    }
    for (const notify of listeners) notify();
  }

  let subscription: (() => void) | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let retryDelay = 500;
  let stopped = false;

  function reconnect() {
    if (stopped || retry !== undefined) return;
    retry = setTimeout(() => {
      retry = undefined;
      subscribe();
    }, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 8000);
  }

  function subscribe() {
    if (stopped) return;
    subscription?.();
    const current = client.subscribe(watchRules, {}, (next) => {
      retryDelay = 500;
      applySnapshot(next);
    }, { onClosed: reconnect });
    subscription = current;
    void current.ready.catch(reconnect);
  }

  subscribe();

  return () => {
    stopped = true;
    clearTimeout(retry);
    subscription?.();
    removeTransform?.();
    removeBlock();
    removeMarkdown();
    removeSettings();
    listeners.clear();
  };
}
