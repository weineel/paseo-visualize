import type { PluginTimelineTransformResult } from "@getpaseo/plugin";
import { z } from "zod";
import {
  blockPayloadSchema, fileReferenceSchema, ruleKey, ruleViewSchema,
  type BlockPayload, type RuleView,
} from "./rules.ts";

export const textKind = "visualize-markdown";
export const blockKind = "visualize-block";
export const textDataSchema = z.object({ text: z.string() });
export const blockDataSchema = z.object({
  rule: ruleViewSchema,
  raw: z.string(),
  payload: blockPayloadSchema,
  filePolicyRevision: z.string(),
});
export type BlockData = z.infer<typeof blockDataSchema>;

interface MatchedBlock {
  start: number;
  end: number;
  rule: RuleView;
  payload: BlockPayload;
}

interface OpeningFence {
  marker: string;
  count: number;
  name: string;
  quoteDepth: number;
}

function quotePrefix(line: string) {
  const prefix = /^(?: {0,3}>[ \t]?)*/.exec(line)?.[0] ?? "";
  return { text: line.slice(prefix.length), depth: prefix.split(">").length - 1 };
}

function openingFence(value: string): OpeningFence | null {
  const { text, depth } = quotePrefix(value);
  const match = /^ {0,3}(\x60{3,}|~{3,})([^\r\n]*)$/.exec(text);
  if (!match || (match[1][0] === "\x60" && match[2].includes("\x60"))) return null;
  return {
    marker: match[1][0],
    count: match[1].length,
    name: match[2].trim().split(/\s/, 1)[0],
    quoteDepth: depth,
  };
}

function closesFence(value: string, fence: OpeningFence) {
  const { text, depth } = quotePrefix(value);
  const close = /^ {0,3}(\x60{3,}|~{3,})[ \t]*$/.exec(text);
  return depth === fence.quoteDepth && !!close && close[1][0] === fence.marker && close[1].length >= fence.count;
}

function escapedAt(text: string, index: number): boolean {
  let precedingSlashes = 0;
  while (index > 0 && text[--index] === "\\") precedingSlashes += 1;
  return precedingSlashes % 2 === 1;
}

function inlineCodeSpans(text: string): { start: number; end: number }[] {
  const runs = [...text.matchAll(/\x60+/g)];
  const nextRun = new Map<number, number>();
  const closingIndexes: (number | undefined)[] = [];
  for (let i = runs.length - 1; i >= 0; i--) {
    const count = runs[i][0].length;
    closingIndexes[i] = nextRun.get(count);
    nextRun.set(count, i);
  }

  const spans = [];
  for (let i = 0; i < runs.length; i++) {
    const closing = closingIndexes[i];
    if (closing === undefined || escapedAt(text, runs[i].index)) continue;
    spans.push({ start: runs[i].index, end: runs[closing].index + runs[closing][0].length });
    i = closing;
  }
  return spans;
}

function scanCodex(text: string, offset: number, rules: ReadonlyMap<string, RuleView>, matches: MatchedBlock[]) {
  if (!text.includes("\ue200")) return;
  const inlineCode = inlineCodeSpans(text);
  let span = 0;
  for (const match of text.matchAll(/\ue200([\w.+-]+)\ue202([^\ue200\ue201]*)\ue201/g)) {
    const start = match.index;
    const rule = rules.get("codex:" + match[1]);
    if (!rule || escapedAt(text, start)) continue;

    while (inlineCode[span] && inlineCode[span].end <= start) span++;
    if (inlineCode[span] && inlineCode[span].start <= start) continue;
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    if (/^(?: {4}| {0,3}\t)/.test(quotePrefix(text.slice(lineStart, start)).text)) continue;

    try {
      const value: unknown = JSON.parse(match[2]);
      const json = blockPayloadSchema.safeParse(value);
      if (!json.success) continue;
      if (rule.rule.renderer.type === "file" && !fileReferenceSchema.safeParse(json.data).success) continue;
      matches.push({ start: offset + start, end: offset + start + match[0].length, rule, payload: json.data });
    } catch {
      // Preserve malformed references as Markdown.
    }
  }
}

function findBlocks(text: string, rules: ReadonlyMap<string, RuleView>): MatchedBlock[] {
  const matches: MatchedBlock[] = [];
  let plainStart = 0;
  let open: { fence: OpeningFence; start: number; bodyStart: number } | null = null;

  for (const line of text.matchAll(/[^\n]*\n|[^\n]+$/g)) {
    const value = line[0].replace(/\r?\n$/, "");
    if (open && open.fence.quoteDepth > quotePrefix(value).depth) {
      open = null;
      plainStart = line.index;
    }
    if (open) {
      if (!closesFence(value, open.fence)) continue;
      const rule = open.fence.quoteDepth === 0 ? rules.get("fence:" + open.fence.name) : undefined;
      if (rule) {
        matches.push({
          start: open.start,
          end: line.index + value.length,
          rule,
          payload: text.slice(open.bodyStart, line.index).replace(/\r?\n$/, ""),
        });
      }
      open = null;
      plainStart = line.index + line[0].length;
      continue;
    }

    const fence = openingFence(value);
    if (!fence) continue;
    scanCodex(text.slice(plainStart, line.index), plainStart, rules, matches);
    open = { fence, start: line.index, bodyStart: line.index + line[0].length };
  }

  if (!open) scanCodex(text.slice(plainStart), plainStart, rules, matches);
  return matches;
}

export function createTransform(rules: readonly RuleView[], filePolicyRevision: string) {
  const enabled = new Map(rules.filter(({ rule }) => rule.enabled).map((entry) => [ruleKey(entry.rule), entry]));
  return ({ item }: { item: { text: string } }): PluginTimelineTransformResult | undefined => {
    const text = item.text;
    const matches = findBlocks(text, enabled);
    if (matches.length === 0) return undefined;

    const items: PluginTimelineTransformResult["items"] = [];
    let cursor = 0;
    function writeText(end: number) {
      const segment = text.slice(cursor, end);
      if (!segment.trim()) return;
      items.push({ type: "plugin", id: "text-" + cursor, kind: textKind, version: 1, data: { text: segment } });
    }

    for (const match of matches) {
      writeText(match.start);
      items.push({
        type: "plugin", id: "block-" + match.start, kind: blockKind, version: 1,
        data: {
          rule: match.rule, raw: text.slice(match.start, match.end),
          payload: match.payload, filePolicyRevision,
        },
      });
      cursor = match.end;
    }
    writeText(text.length);
    return { items };
  };
}
