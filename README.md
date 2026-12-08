# Paseo Visualize

Paseo 在 Agent 回复中展示 Codex `visualize` 和自定义具名块，按原来的顺序保留正文。点击卡片上的「用 Paseo 打开」，可在桌面或手机的 Paseo 文件面板操作交互预览并返回对话。

![Paseo 文件面板中 Codex Visualize 生成的构建耗时图表](assets/codex-visualize.png)

## 安装

从 GitHub 安装。

    paseo plugin add git:weineel/paseo-visualize

本地开发时从插件目录执行。

    paseo plugin add "$PWD"

本插件的兼容基线为 Paseo 0.18.2。安装后在 **设置 → 插件 → Paseo Visualize** 打开规则设置。插件运行在目标 daemon 上，同一 daemon 下的各工作区和设备共用配置。查看已加载状态可以运行 `paseo plugin ls paseo-visualize`。

如果安装了 Better Paseo，回复里却仍显示 `visualize` 原始标记，请在 **设置 → 插件 → Better Paseo → Chat presentation** 关闭 **Plugin markdown for replies**。Paseo 采用首个处理该回复的插件。关闭这项后，Visualize 可以接管匹配的回复，普通回复使用 Paseo 默认 Markdown。设置作用于连接同一 daemon 的客户端。

## 在 Paseo 中配置

打开设置页可以添加、编辑、停用或删除规则。匹配选项为 **Codex 块**和 **Markdown 围栏**，名称精确匹配。同一语法和名称只能对应一条规则。预置的 Codex `visualize` 识别消息引用的 HTML 文件。

在 **Tools & prompts** 启用 Paseo 工具注入后，新开或重新打开会话，即可让 Agent 通过 `visualize_rules` 读规则和修订号，用 `visualize_save_rule` 保存规则和 HTML。编辑已有规则时，`change.previous` 填写原规则的 `syntax` 和 `name`。Paseo 会按当前 Agent 的权限配置处理工具调用。规则变更会更新已打开的历史，停用规则后对应片段回到原文。

对话中的卡片显示文件状态。插件检查该消息所属工作区及设置页中添加的目录，检查通过后才显示「用 Paseo 打开」。每行填写一个 daemon 上的绝对路径，附加目录适用于它的所有工作区。点击后，Paseo 从连接的 daemon 加载 HTML 并运行预览脚本。桌面和 Web 的文件面板中，打开后的 HTML 可以通过框架内导航发起外部请求。

## 让独立 Agent 编辑

设置页会显示规则文件的绝对路径。默认是目标 daemon 的 `$PASEO_HOME/paseo-visualize/rules.json`，未指定 `PASEO_HOME` 时使用 `~/.paseo/paseo-visualize/rules.json`。独立运行的 Codex CLI 或 Claude Code 可以在能访问这些文件的环境中处理它们。

例如让 Agent 在规则文件旁的 `components/` 下写一份 `score.html`，然后在现有 `rules` 数组下加一项。

    {
      "syntax": "fence",
      "name": "score",
      "enabled": true,
      "renderer": { "type": "html", "component": "score.html" }
    }

规则文档形如 `{"version": 1, "rules": [...]}`。`component` 是该目录中的文件名。保留需要的其他规则。建议先写完 HTML 再保存规则 JSON。保存有效内容后各客户端收到新配置。文件仍在编写或格式有误时，继续使用上一份可运行的版本，设置页会显示原因。并行编辑相同内容时应在保存前重读目标文件并合并变更。

组件可使用本地的一份 HTML 文件，CSS 与 JavaScript 写在文件内。脚本可读取 `window.paseoVisualize`，其中 `syntax` 和 `name` 标识命中的规则，`payload` 是本条块的数据。Codex 块提供 JSON 值，Markdown 围栏提供正文字符串。

    <p id="score-output"></p>
    <button type="button" id="score-action">排序</button>
    <script>
      const rows = JSON.parse(window.paseoVisualize.payload);
      const output = document.querySelector("#score-output");
      function show(values) {
        output.textContent = values.map(row => row.name + " " + row.score).join("，");
      }
      document.querySelector("#score-action").onclick = () => {
        show([...rows].sort((a, b) => a.score - b.score));
      };
      show(rows);
    </script>

启用后，具名围栏的示例正文如下。对于非纯文本的数据格式，由组件解析并展示可理解的错误。

    ```score
    [{"name":"Ada","score":90},{"name":"Lin","score":15}]
    ```

匹配在完整标记或围栏闭合后发生。行内代码、普通代码围栏内的 Codex 标记会按 Markdown 展示。演示已注册围栏时可在外层使用一层更长的 Markdown 围栏。

组件和当前消息的数据会生成一份自包含 HTML 文档，由 Paseo 的内置文件预览打开。组件应内嵌依赖。若引用所在目录不在检查范围内，可以在插件设置中添加该目录。插件检查的 HTML 大小上限为 1 MiB。

## 开发

    npm ci
    npm run check

`npm run check` 运行类型检查和消息识别、规则持久化及路径范围的测试。客户端和服务端入口由 Paseo 自己编译和加载。
