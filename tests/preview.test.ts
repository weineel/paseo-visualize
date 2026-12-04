import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { previewDocument } from "../shared/html.ts";
import { readReferencedHtml } from "../server/preview.ts";

test("auto-reads exact HTML references within the workspace or a daemon setting", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "visualize-preview-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repo = join(root, "project");
  const peer = join(root, "project-extra");
  await mkdir(repo);
  await mkdir(peer);
  const within = join(repo, "预览 (1).html");
  const outside = join(peer, "stash.html");
  await writeFile(within, "<h1>Inside</h1>");
  await writeFile(outside, "<h1>Outside</h1>");

  assert.equal((await readReferencedHtml(within, [repo])).status, "inline");
  assert.deepEqual(await readReferencedHtml(outside, [repo]), { status: "outside" });
  assert.equal((await readReferencedHtml(outside, [repo, peer])).status, "inline");
  assert.deepEqual(await readReferencedHtml(outside, [repo]), { status: "outside" });

  const redirected = join(repo, "redirect.html");
  await symlink(outside, redirected);
  assert.deepEqual(await readReferencedHtml(redirected, [repo]), { status: "outside" });
  const localAlias = join(repo, "alias.html");
  await symlink(within, localAlias);
  assert.equal((await readReferencedHtml(localAlias, [repo])).status, "inline");
  assert.equal((await readReferencedHtml(join(repo, "missing.html"), [repo])).status, "error");
  assert.equal((await readReferencedHtml(repo, [root])).status, "error");
});

test("places the document policy first and preserves each preview's independent data", () => {
  const payload = { label: "Stash <示例>" };
  const a = previewDocument("<p>Table</p>", { syntax: "fence", name: "score", payload });
  const b = previewDocument("<p>Table</p>", { syntax: "fence", name: "score", payload: { label: "Another" } });
  assert.match(a, /Content-Security-Policy.*default-src 'none'/);
  assert.ok(a.indexOf("Content-Security-Policy") < a.indexOf("window.paseoVisualize"));
  assert.ok(!a.includes(payload.label));
  assert.ok(a.includes("Stash \\u003c示例>"));
  assert.ok(b.includes("Another"));
  assert.notEqual(a, b);
});
