import { defineRpc, defineSettings, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
import { absolutePathSchema, blockPayloadSchema, keySchema, mutationSchema, ruleViewSchema, rulesSnapshotSchema } from "./rules.ts";

export const previewSettings = defineSettings({
  id: "visualize-preview",
  scope: "host",
  version: 1,
  schema: z.object({ directories: z.array(absolutePathSchema).default([]) }),
});

export const watchRules = defineSubscription({
  name: "rules.watch",
  input: z.object({}),
  event: rulesSnapshotSchema,
});

export const inspectRule = defineRpc({
  name: "rules.inspect",
  input: keySchema,
  output: z.object({ rule: ruleViewSchema.shape.rule, html: z.string().optional(), revision: z.string() }),
});
export const saveRule = defineRpc({
  name: "rules.save",
  input: mutationSchema,
  output: rulesSnapshotSchema,
});

export const previewWork = defineRpc({
  name: "preview.prepare",
  input: z.object({
    agentId: z.string().min(1),
    rule: keySchema,
    version: z.string(),
    payload: blockPayloadSchema,
    target: z.enum(["inline", "panel"]),
  }),
  output: z.discriminatedUnion("status", [
    z.object({ status: z.literal("inline"), html: z.string() }),
    z.object({ status: z.literal("file"), path: z.string() }),
    z.object({ status: z.literal("outside") }),
    z.object({ status: z.literal("error"), message: z.string() }),
  ]),
});
