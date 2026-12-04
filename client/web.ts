import { createElement } from "react";
import { Platform } from "react-native";

export function canPreviewInline(): boolean {
  return Platform.OS === "web";
}

/** This element belongs to one plugin row. The sandbox gives the document an opaque origin. */
export function WebPreview({ html, title, wide }: { html: string; title: string; wide: boolean }) {
  if (!canPreviewInline()) return null;
  return createElement("iframe", {
    src: "data:text/html;charset=utf-8," + encodeURIComponent(html),
    sandbox: "allow-scripts",
    referrerPolicy: "no-referrer",
    title,
    "data-testid": "paseo-visualize-iframe",
    style: { display: "block", width: "100%", height: wide ? 590 : 450, border: 0 },
  });
}
