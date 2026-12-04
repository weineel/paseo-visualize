import { z } from "zod";

export const syntaxSchema = z.enum(["codex", "fence"]);
export const nameSchema = z.string().min(1).max(80).regex(/^[\w.+-]+$/, "Use letters, numbers, dots, underscores, + or -.");
export const keySchema = z.object({ syntax: syntaxSchema, name: nameSchema });
export const componentFileSchema = z.string().regex(/^[\w-][\w.-]*\.html?$/i, "Use a single .html or .htm filename.");
export const sourceSchema = z.string().min(1).refine((text) => /<[a-z!/]/i.test(text), "Enter an HTML document or fragment.");

export const ruleSchema = keySchema.extend({
  enabled: z.boolean().default(true),
  renderer: z.discriminatedUnion("type", [
    z.object({ type: z.literal("file") }),
    z.object({ type: z.literal("html"), component: componentFileSchema }),
  ]),
}).refine((rule) => rule.renderer.type !== "file" || rule.syntax === "codex", "An HTML file reference uses a Codex block.");

export const configSchema = z.object({ version: z.literal(1), rules: z.array(ruleSchema) }).superRefine(({ rules }, ctx) => {
  const keys = new Set<string>();
  for (const rule of rules) {
    const key = ruleKey(rule);
    if (keys.has(key)) ctx.addIssue({ code: "custom", message: "Duplicate rule: " + key });
    keys.add(key);
  }
});

export const ruleViewSchema = z.object({ rule: ruleSchema, version: z.string() });
export const rulesSnapshotSchema = z.object({
  revision: z.string(),
  filePolicyRevision: z.string(),
  rules: z.array(ruleViewSchema),
  directory: z.string(),
  issue: z.string().nullable(),
});

export const editSchema = keySchema.extend({
  enabled: z.boolean(),
  renderer: z.enum(["file", "html"]),
  html: sourceSchema.optional(),
});
export const mutationSchema = z.object({
  revision: z.string(),
  change: z.discriminatedUnion("type", [
    z.object({ type: z.literal("save"), previous: keySchema.optional(), rule: editSchema }),
    z.object({ type: z.literal("remove"), rule: keySchema }),
  ]),
});

export const absolutePathSchema = z.string().refine(
  (value) => /^(?:\/(?!\/)|[a-z]:[\\/]|\\\\[^\\])/i.test(value) && !/[\u0000-\u001f]/.test(value),
  "Use an absolute path on the Paseo daemon.",
);
export const htmlPathSchema = absolutePathSchema.refine((value) => /\.html?$/i.test(value), "Use a .html or .htm file.");
export const fileReferenceSchema = z.object({
  path: htmlPathSchema,
  title: z.string().optional(),
  mode: z.literal("wide").optional(),
});
export const blockPayloadSchema = z.json();

export type RuleKey = z.infer<typeof keySchema>;
export type Rule = z.infer<typeof ruleSchema>;
export type Config = z.infer<typeof configSchema>;
export type RulesSnapshot = z.infer<typeof rulesSnapshotSchema>;
export type RuleView = z.infer<typeof ruleViewSchema>;
export type Mutation = z.infer<typeof mutationSchema>;
export type Edit = z.infer<typeof editSchema>;
export type BlockPayload = z.infer<typeof blockPayloadSchema>;

export const initialConfig: Config = {
  version: 1,
  rules: [{ syntax: "codex", name: "visualize", enabled: true, renderer: { type: "file" } }],
};

export function ruleKey(rule: RuleKey): string {
  return rule.syntax + ":" + rule.name;
}
