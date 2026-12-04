import type { BlockPayload, RuleKey } from "./rules.ts";

export interface ComponentInput extends RuleKey {
  payload: BlockPayload;
}

// The HTML comes from an agent or user. Keep this preamble before any of its markup.
const policy = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
  "object-src 'none'",
].join("; ");

export function previewDocument(html: string, input?: ComponentInput): string {
  const data = input ? JSON.stringify(input).replace(/</g, "\\u003c") : null;
  return [
    "<!doctype html>",
    '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<style>:root{color-scheme:light dark}body{margin:0}</style>",
    data === null ? "" : "<script>window.paseoVisualize = Object.freeze(" + data + ");</script>",
    html.replace(/^\uFEFF/, ""),
  ].join("\n");
}
