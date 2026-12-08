import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { previewDocument } from "../shared/html.ts";
import { previewWork } from "../shared/rpc.ts";
import { checkReferencedHtml } from "../server/preview.ts";

test("checks scoped HTML references without returning an HTML document", async (t) => {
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

  const checkedPath = await realpath(within);
  assert.deepEqual(await checkReferencedHtml(within, [repo]), { status: "file", path: checkedPath });
  assert.deepEqual(await checkReferencedHtml(outside, [repo]), { status: "outside" });
  assert.deepEqual(await checkReferencedHtml(outside, [repo, peer]), { status: "file", path: await realpath(outside) });
  assert.deepEqual(await checkReferencedHtml(outside, [repo]), { status: "outside" });

  const redirected = join(repo, "redirect.html");
  await symlink(outside, redirected);
  assert.deepEqual(await checkReferencedHtml(redirected, [repo]), { status: "outside" });
  const localAlias = join(repo, "alias.html");
  await symlink(within, localAlias);
  assert.deepEqual(await checkReferencedHtml(localAlias, [repo]), { status: "file", path: checkedPath });
  assert.equal((await checkReferencedHtml(join(repo, "missing.html"), [repo])).status, "error");
  assert.equal((await checkReferencedHtml(repo, [root])).status, "error");
});

test("the preview RPC supports only the file panel", () => {
  const input = { agentId: "fixture", rule: { syntax: "fence", name: "score" }, version: "1", payload: "[]" };
  assert.equal(previewWork.input.safeParse({ ...input, target: "panel" }).success, true);
  assert.equal(previewWork.input.safeParse({ ...input, target: "inline" }).success, false);
  assert.equal(previewWork.output.safeParse({ status: "inline", html: "<p>Example</p>" }).success, false);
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
