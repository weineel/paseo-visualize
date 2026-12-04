# Paseo Visualize

Paseo Visualize renders named blocks inside assistant replies. It ships a rule for Codex Visualize and lets you add rules for Codex block types and named Markdown fences in Settings.

Install it on a Paseo daemon with the official plugin CLI. For local development, run the following command from the plugin directory.

    paseo plugin add "$PWD"

Go to **Settings → Plugins → Paseo Visualize → Paseo Visualize**. Rules are shared by workspaces on the same daemon. Connected clients apply new rules to open conversations and history. On mobile, open an interactive component in Paseo's HTML file preview.

The plugin uses Paseo's agent tools to let an agent create and edit rules. Enable **Inject tools into agents** under **Tools & prompts**, then start or reopen an agent. Ask it to call `visualize_rules` before saving with `visualize_save_rule`.

See the [authoring guide](README.md) for the file format and component input.
