import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useAgent, useRpc } from "@getpaseo/plugin/client";
import { Markdown } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { fileReferenceSchema } from "../shared/rules.ts";
import { previewWork } from "../shared/rpc.ts";
import type { BlockData } from "../shared/timeline.ts";
import { canPreviewInline, WebPreview } from "./web.ts";

type OpenFile = (workspaceId: string, path: string) => void;

export function MarkdownSegment({ item }: PluginTimelineItemProps<{ text: string }>) {
  return <Markdown>{item.data.text}</Markdown>;
}

function fileLink(path: string): string {
  const href = path.replace(/\\/g, "/").split("/").map(encodeURIComponent).join("/")
    .replace(/^([a-z])%3A(?=\/)/i, "$1:");
  return "[用 Paseo 打开](<" + href + ">)";
}

function displayName(path: string) {
  return path.split(/[\\/]/).at(-1) || path;
}

export function VisualizeBlock({
  agentId, item: { data }, theme, openFile,
}: PluginTimelineItemProps<BlockData> & { openFile?: OpenFile }) {
  const prepare = useRpc(previewWork);
  const workspaceId = useAgent(agentId, (agent) => agent.workspaceId);
  const [refresh, setRefresh] = useState(0);
  const [linkError, setLinkError] = useState<string>();
  const { rule, version } = data.rule;
  const inline = canPreviewInline();
  const parsed = rule.renderer.type === "file" ? fileReferenceSchema.safeParse(data.payload) : null;
  const file = parsed?.success ? parsed.data : null;
  const request = file && !inline ? null : JSON.stringify({
    agentId,
    rule: { syntax: rule.syntax, name: rule.name },
    version,
    payload: data.payload,
    target: inline ? "inline" : "panel",
  });
  const key = [request, file ? data.filePolicyRevision : "", refresh].join("\0");
  const [result, setResult] = useState<{
    key: string;
    value: Awaited<ReturnType<typeof prepare>>;
  }>();

  useEffect(() => {
    if (!request) return;
    let current = true;
    void prepare(previewWork.input.parse(JSON.parse(request))).then((value) => {
      if (current) setResult({ key, value });
    }, (error: unknown) => {
      if (current) setResult({ key, value: { status: "error", message: error instanceof Error ? error.message : String(error) } });
    });
    return () => { current = false; };
  }, [key, request, prepare]);

  const value = result?.key === key ? result.value : undefined;
  const path = file?.path ?? (value?.status === "file" ? value.path : undefined);
  const title = file?.title || (file ? displayName(file.path) : rule.name);
  const status = value?.status === "outside" ? "文件位于自动预览范围外" : value?.status === "error" ? value.message : undefined;
  const loading = request !== null && !value;
  const colors = theme.colors;

  function openPanel(path: string) {
    if (!openFile || !workspaceId) return;
    try {
      setLinkError(undefined);
      openFile(workspaceId, path);
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <View testID="paseo-visualize-block" style={{ borderColor: colors.border, borderWidth: 1, borderRadius: 8, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 6, backgroundColor: colors.surface1 }}>
        <Text accessibilityRole="header" style={{ fontWeight: "600", color: colors.foreground }}>{title}</Text>
        {file && title !== displayName(file.path) && (status || !inline)
          ? <Text selectable style={{ color: colors.foregroundMuted }}>{displayName(file.path)}</Text>
          : null}
        {loading ? <ActivityIndicator accessibilityLabel="加载预览" color={colors.accent} /> : null}
        {status ? <Text accessibilityLiveRegion="polite" style={{ color: colors.foregroundMuted }}>{status}</Text> : null}
        {linkError ? <Text accessibilityLiveRegion="polite" style={{ color: colors.statusDanger }}>{linkError}</Text> : null}
        {path && (openFile && workspaceId && !linkError
          ? <Pressable accessibilityRole="button" onPress={() => openPanel(path)}><Text style={{ color: colors.accent }}>用 Paseo 打开</Text></Pressable>
          : <Markdown>{fileLink(path)}</Markdown>)}
        {!path && value?.status === "error" ? (
          <Pressable accessibilityRole="button" onPress={() => setRefresh((previous) => previous + 1)}>
            <Text style={{ color: colors.accent }}>重试</Text>
          </Pressable>
        ) : null}
      </View>
      {value?.status === "inline" ? <WebPreview html={value.html} title={title} wide={file?.mode === "wide"} /> : null}
    </View>
  );
}
