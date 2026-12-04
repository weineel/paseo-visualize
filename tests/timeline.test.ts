import assert from "node:assert/strict";
import { test } from "node:test";
import { createTransform, blockKind, textKind } from "../shared/timeline.ts";
import { initialConfig, type Rule, type RuleView } from "../shared/rules.ts";

const backticks = "\x60\x60\x60";
const score: Rule = { syntax: "fence", name: "score", enabled: true, renderer: { type: "html", component: "score.html" } };
const views: RuleView[] = [...initialConfig.rules, score].map((rule) => ({ rule, version: rule.name }));
const transform = createTransform(views, "policy-a");
function marker(name: string, body: string) {
  return "\ue200" + name + "\ue202" + body + "\ue201";
}
const file = marker("visualize", '{"path":"/test/图 (v2).html","mode":"wide"}');
const table = [backticks + "score", '{"name":"Ada","score":10}', backticks].join("\n");

test("matches the two named block formats and preserves exact surrounding Markdown", () => {
  const text = "## Results\n\n" + file + "\n\n**Between**\n\n" + table + "\n\n[End](https://example.com)";
  const items = transform({ item: { text } })!.items;
  assert.deepEqual(items.map((part) => part.kind), [textKind, blockKind, textKind, blockKind, textKind]);
  assert.deepEqual(items.map(({ data }) => "text" in Object(data) && (data as {text: string}).text).filter(Boolean),
    ["## Results\n\n", "\n\n**Between**\n\n", "\n\n[End](https://example.com)"]);
  assert.deepEqual((items[1].data as {payload: unknown}).payload, { path: "/test/图 (v2).html", mode: "wide" });
  assert.equal((items[3].data as {payload: unknown}).payload, '{"name":"Ada","score":10}');
});

test("keeps source identities stable when streaming closes blocks and appends more content", () => {
  assert.equal(transform({ item: { text: file.slice(0, -1) } }), undefined);
  assert.equal(transform({ item: { text: table.slice(0, -2) } }), undefined);
  const first = transform({ item: { text: file } })!.items[0];
  const later = transform({ item: { text: file + "\n" + table + "\n" + file } })!.items;
  const blocks = later.filter(({ kind }) => kind === blockKind);
  assert.equal(blocks[0].id, first.id);
  assert.equal(new Set(blocks.map(({ id }) => id)).size, 3);
});

test("leaves unknown, malformed, escaped and quoted examples to the host", () => {
  const unknown = marker("future", "{}");
  const malformed = marker("visualize", "not-json");
  const invalidPath = marker("visualize", '{"path":"/test/report.md"}');
  for (const text of [
    unknown, malformed, invalidPath, "\\" + file, "\x60" + file + "\x60",
    backticks + "text\n" + file + "\n" + backticks,
    backticks + "\x60markdown\n" + table + "\n" + backticks + "\x60",
    "> " + backticks + "score\n> example\n> " + backticks,
    "    " + file,
  ]) {
    assert.equal(transform({ item: { text } }), undefined, text);
  }
  const mixed = transform({ item: { text: malformed + "\n\n" + file } })!.items;
  assert.equal((mixed[0].data as { text: string }).text, malformed + "\n\n");
});

test("supports CRLF and tildes, keeps dialects independent, and releases disabled rules", () => {
  const codexScore: RuleView = { rule: { ...score, syntax: "codex" }, version: "score-codex" };
  const project = createTransform([...views, codexScore], "policy-b");
  const items = project({ item: { text: "~~~score\r\nexample\r\n~~~\r\n" + marker("score", '{"score":1}') } })!.items;
  assert.equal(items.length, 2);
  assert.equal((items[0].data as { payload: unknown }).payload, "example");
  assert.deepEqual((items[1].data as { payload: unknown }).payload, { score: 1 });
  assert.equal(createTransform(views.map(({ rule, version }) => ({ rule: { ...rule, enabled: false }, version })), "new")({ item: { text: file } }), undefined);
});
