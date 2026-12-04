import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsRow, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useState, useSyncExternalStore } from "react";
import { Text, TextInput, View } from "react-native";
import { inspectRule, previewSettings, saveRule } from "../shared/rpc.ts";
import { editSchema, ruleKey, type Edit, type RuleKey, type RulesSnapshot } from "../shared/rules.ts";

export interface RulesReplica {
  getSnapshot(): RulesSnapshot | null;
  subscribe(callback: () => void): () => void;
}

const newRule: Edit = { syntax: "fence", name: "", enabled: true, renderer: "html", html: "" };
const syntaxOptions = [{ label: "Codex 块", value: "codex" }, { label: "Markdown 围栏", value: "fence" }] as const;

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function PreviewDirectories({ theme }: Pick<PluginSurfaceProps, "theme">) {
  const settings = useSettings(previewSettings);
  const [draft, setDraft] = useState<{ lines: string; revision: string }>();
  const colors = theme.colors;
  const inputStyle = { padding: 10, color: colors.foreground, borderColor: colors.border, borderRadius: 6, borderWidth: 1 };
  const value = settings.status === "ready" ? settings.values.directories.join("\n") : "";

  async function save() {
    if (!draft) return;
    const directories = Array.from(new Set(draft.lines.split("\n").map((line) => line.trim()).filter(Boolean)));
    if (await settings.save({ directories }, draft.revision)) setDraft(undefined);
  }

  return (
    <SettingsSection title="HTML 自动预览目录">
      <SettingsCard>
        <SettingsRow label="附加目录" hint="每行一个 daemon 上的绝对路径。消息所属工作区始终在自动预览范围内。">
          <TextInput
            accessibilityLabel="附加目录" testID="visualize-directories" multiline autoCapitalize="none" autoCorrect={false}
            editable={settings.status === "ready" && !settings.saving}
            placeholder="/path/to/artifacts" placeholderTextColor={colors.foregroundMuted}
            style={[inputStyle, { minHeight: 68, textAlignVertical: "top" }]}
            value={draft?.lines ?? value}
            onChangeText={(lines) => {
              if (settings.status === "ready") setDraft({ lines, revision: draft?.revision ?? settings.revision });
            }}
          />
        </SettingsRow>
        {settings.saveError ? (
          <SettingsAction label={message(settings.saveError)} actionLabel="读取最新目录"
            onPress={() => { setDraft(undefined); void settings.reload(); }} />
        ) : null}
        {settings.status === "invalid" ? (
          <SettingsAction label={message(settings.error)} actionLabel="清空附加目录"
            onPress={() => { void settings.reset(); }} />
        ) : null}
        {settings.status === "error" ? (
          <SettingsAction label={message(settings.error)} actionLabel="重试"
            onPress={() => { void settings.reload(); }} />
        ) : null}
        <SettingsAction label="应用到这个 daemon" actionLabel="保存目录"
          disabled={!draft || settings.saving} onPress={() => { void save(); }} />
      </SettingsCard>
    </SettingsSection>
  );
}

export function VisualizeSettings({ theme, replica }: PluginSurfaceProps & { replica: RulesReplica }) {
  const snapshot = useSyncExternalStore(replica.subscribe, replica.getSnapshot, replica.getSnapshot);
  const inspect = useRpc(inspectRule);
  const save = useRpc(saveRule);
  const [draft, setDraft] = useState<{ revision: string; previous?: RuleKey; rule: Edit }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const colors = theme.colors;
  const inputStyle = { padding: 10, color: colors.foreground, borderColor: colors.border, borderRadius: 6, borderWidth: 1 };

  async function edit(key: RuleKey) {
    setBusy(true);
    setError(undefined);
    try {
      const entry = await inspect(key);
      setDraft({
        revision: entry.revision, previous: key,
        rule: { ...entry.rule, renderer: entry.rule.renderer.type, ...(entry.html === undefined ? {} : { html: entry.html }) },
      });
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  async function submit(remove: boolean) {
    if (!draft) return;
    setError(undefined);
    if (remove && !draft.previous) return;
    const parsed = editSchema.safeParse({ ...draft.rule, html: draft.rule.renderer === "html" ? draft.rule.html : undefined });
    if (!remove && !parsed.success) {
      setError(parsed.error.issues[0]?.message || "请检查规则内容");
      return;
    }
    setBusy(true);
    try {
      if (remove && draft.previous) {
        await save({ revision: draft.revision, change: { type: "remove", rule: draft.previous } });
      } else if (parsed.success) {
        await save({ revision: draft.revision, change: { type: "save", previous: draft.previous, rule: parsed.data } });
      }
      setDraft(undefined);
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  function change(patch: Partial<Edit>) {
    setDraft((current) => current && ({ ...current, rule: { ...current.rule, ...patch } }));
  }

  return (
    <View style={{ gap: 18 }}>
      <SettingsSection title="渲染规则">
        <SettingsCard>
          {snapshot?.rules.map(({ rule }) => (
            <SettingsAction key={ruleKey(rule)} label={rule.name}
              hint={(rule.syntax === "codex" ? "Codex 块" : "Markdown 围栏") + (rule.enabled ? " · 已启用" : " · 已停用")}
              actionLabel={"编辑 " + rule.name} disabled={busy} onPress={() => { void edit(rule); }} />
          ))}
          {!snapshot ? <SettingsRow label="正在连接规则服务" /> : null}
          <SettingsAction label="匹配 Agent 回复中的具名块" actionLabel="新增规则" disabled={!snapshot || busy} onPress={() => {
            if (!snapshot) return;
            setError(undefined);
            setDraft({ revision: snapshot.revision, rule: { ...newRule } });
          }} />
        </SettingsCard>
        {snapshot?.issue ? <Text style={{ color: colors.statusWarning }}>{snapshot.issue}</Text> : null}
      </SettingsSection>
      {draft ? (
        <SettingsSection title={draft.previous ? "编辑规则" : "新增规则"}>
          <SettingsCard>
            <SettingsSelect label="匹配语法" value={draft.rule.syntax} options={syntaxOptions} disabled={busy}
              onValueChange={(syntax) => change({ syntax, ...(syntax === "fence" ? { renderer: "html" as const } : {}) })} />
            <SettingsRow label="类型或围栏名称">
              <TextInput accessibilityLabel="块名称" testID="visualize-rule-name" autoCapitalize="none" autoCorrect={false}
                editable={!busy} value={draft.rule.name} onChangeText={(name) => change({ name })} style={inputStyle} />
            </SettingsRow>
            <SettingsSwitch label="启用规则" value={draft.rule.enabled} disabled={busy} onValueChange={(enabled) => change({ enabled })} />
            {draft.rule.syntax === "codex" ? (
              <SettingsSelect label="渲染器" value={draft.rule.renderer} disabled={busy} options={[
                { label: "HTML 组件", value: "html" }, { label: "读取引用的 HTML 文件", value: "file" },
              ] as const} onValueChange={(renderer) => change({ renderer })} />
            ) : null}
            {draft.rule.renderer === "html" ? (
              <SettingsRow label="HTML/CSS/JS" hint="脚本可从 window.paseoVisualize.payload 取得本次块数据。">
                <TextInput multiline accessibilityLabel="HTML 组件" testID="visualize-rule-html" autoCapitalize="none" autoCorrect={false}
                  editable={!busy} value={draft.rule.html ?? ""} onChangeText={(html) => change({ html })}
                  style={[inputStyle, { minHeight: 130, textAlignVertical: "top" }]} />
              </SettingsRow>
            ) : null}
            <SettingsAction label="更新此 daemon 上的回复" actionLabel="保存规则" disabled={busy}
              onPress={() => { void submit(false); }} />
            <SettingsAction label="放弃当前草稿" actionLabel="取消编辑" disabled={busy}
              onPress={() => { setDraft(undefined); setError(undefined); }} />
            {draft.previous ? (
              <SettingsAction label="移除这条匹配规则" actionLabel="删除规则" disabled={busy} onPress={() => { void submit(true); }} />
            ) : null}
          </SettingsCard>
        </SettingsSection>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={{ color: colors.statusDanger }}>{error}</Text> : null}
      <PreviewDirectories theme={theme} />
      {snapshot ? (
        <SettingsSection title="独立 Agent 配置文件">
          <Text selectable style={{ color: colors.foregroundMuted }}>{snapshot.directory + "/rules.json"}</Text>
        </SettingsSection>
      ) : null}
    </View>
  );
}
