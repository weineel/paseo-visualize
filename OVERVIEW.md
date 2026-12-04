# Paseo Visualize

Preview the HTML linked by Codex Visualize in Paseo conversations. Use Settings to define custom renderers for named Codex blocks and Markdown fences.

Requires Paseo 0.18.2 or later.

Go to **Settings → Plugins → Paseo Visualize → Paseo Visualize**. Rules are shared by workspaces on the same daemon. Connected clients apply new rules to open conversations and history. Desktop previews appear in the conversation. On mobile, use Paseo's HTML file preview. Verification covers Paseo 0.18.2 and 0.19.1 on macOS desktop. Mobile device testing is pending.

The plugin uses Paseo's agent tools to let an agent create and edit rules. Enable **Inject tools into agents** under **Tools & prompts**, then start or reopen an agent. Ask it to call `visualize_rules` before saving with `visualize_save_rule`.

Automatic previews read referenced HTML on the daemon from the message's workspace or directories you add in settings. The daemon sends preview content to the connected Paseo client. Rule definitions and renderer HTML are stored on the daemon. When an agent requests a rule, the tool response can include that rule's HTML and is handled by the agent provider as part of the conversation.

See the [authoring guide](README.md) for the file format and component input.
