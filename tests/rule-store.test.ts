import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { RuleStore } from "../server/rule-store.ts";
import { writeAtomic } from "../server/files.ts";
import { initialConfig, type Config, type Mutation } from "../shared/rules.ts";

const key = { syntax: "fence" as const, name: "score" };
function update(revision: string, name: string, html: string): Mutation {
  return { revision, change: { type: "save", rule: { syntax: "fence", name, renderer: "html", enabled: true, html } } };
}

function observe(store: RuleStore, changed: () => boolean) {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      stop();
      reject(new Error("The on-disk change did not reach subscribers"));
    }, 4_000);
    const stop = store.subscribe(() => {
      if (!changed()) return;
      clearTimeout(timeout);
      stop();
      resolve();
    });
  });
}

test("shares atomic rule updates, rejects stale writes and keeps the last usable external edit", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "visualize-rules-"));
  const store = new RuleStore(root);
  t.after(async () => { store.close(); await rm(root, { recursive: true, force: true }); });
  await store.ready;
  const revision = store.snapshot("file-policy").revision;
  assert.deepEqual(store.snapshot("file-policy").rules.map(({ rule }) => rule), initialConfig.rules);

  const [first, stale] = await Promise.allSettled([
    store.change(update(revision, "score", "<p>First</p>")),
    store.change(update(revision, "stale", "<p>Would be stale</p>")),
  ]);
  assert.equal(first.status, "fulfilled");
  assert.equal(stale.status, "rejected");
  assert.equal((await store.inspect(key)).html, "<p>First</p>");

  const externalFile = join(store.components, "score-external.html");
  const external: Config = { version: 1, rules: [...initialConfig.rules, {
    ...key, enabled: true, renderer: { type: "html", component: "score-external.html" },
  }] };
  await writeFile(externalFile, "<p>External</p>");
  const loaded = observe(store, () => store.get(key)?.html === "<p>External</p>");
  await writeAtomic(store.manifest, JSON.stringify(external));
  await loaded;

  const changed = observe(store, () => store.get(key)?.html === "<p>Changed again</p>");
  await writeAtomic(externalFile, "<p>Changed again</p>");
  await changed;

  const invalid = observe(store, () => store.snapshot("file-policy").issue !== null);
  await writeAtomic(store.manifest, "{");
  await invalid;
  assert.equal(store.get(key)?.html, "<p>Changed again</p>");

  store.close();
  const reopened = new RuleStore(root);
  try {
    await reopened.ready;
    assert.equal(reopened.get(key)?.html, "<p>Changed again</p>");
    assert.ok(reopened.snapshot("file-policy").issue);
  } finally {
    reopened.close();
  }
});
