# Paseo Visualize

Preview the HTML linked by Codex Visualize in Paseo conversations. Use Settings to define custom renderers for named Codex blocks and Markdown fences.

Requires Paseo 0.18.2 or later.

Go to **Settings → Plugins → Paseo Visualize → Paseo Visualize**. Rules are shared by workspaces on the same daemon. Connected clients apply new rules to open conversations and history. Matched blocks display a card in the conversation. Choose **Open in Paseo** to run the interactive HTML in Paseo's file preview on desktop or mobile. Mobile device testing is pending.

The plugin uses Paseo's agent tools to let an agent create and edit rules. Enable **Inject tools into agents** under **Tools & prompts**, then start or reopen an agent. Ask it to call `visualize_rules` before saving with `visualize_save_rule`.

The daemon checks referenced HTML paths against the message's workspace and directories you add in settings. A card offers to open the file after the check passes and uses the path returned by the daemon. Paseo loads the HTML from the connected daemon when you choose to open the file. On desktop and web, an opened document can initiate an external request by navigating its frame. The plugin sends its requests to the connected Paseo daemon.

Rule definitions and renderer HTML are stored on the daemon. When an agent requests a rule, the tool response can include that rule's HTML and is handled by the agent provider as part of the conversation.

See the [authoring guide](README.md) for the file format and component input.
