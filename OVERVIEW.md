# Paseo Visualize

Preview the HTML linked by Codex Visualize in Paseo conversations. Use Settings to define custom renderers for named Codex blocks and Markdown fences.

Requires Paseo 0.18.2 or later.

Go to **Settings → Plugins → Paseo Visualize → Paseo Visualize**. Rules are shared by workspaces on the same daemon. Connected clients apply new rules to open conversations and history. On mobile, open an interactive component in Paseo's HTML file preview.

The plugin uses Paseo's agent tools to let an agent create and edit rules. Enable **Inject tools into agents** under **Tools & prompts**, then start or reopen an agent. Ask it to call `visualize_rules` before saving with `visualize_save_rule`.

See the [authoring guide](README.md) for the file format and component input.
