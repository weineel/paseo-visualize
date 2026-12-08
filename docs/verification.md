# Paseo Visualize 验收记录

## 文件打开检查

2026-12-08。在官方 Paseo 0.19.1 桌面重放同一条 Codex Visualize 回复。将测试文件替换为指向检查目录外的符号链接后，卡片显示目录提示。移走文件后，卡片提示找不到文件。重新放回文件，点击「重试」，检查期间仍无打开入口，检查成功后才显示「用 Paseo 打开」。点击后在 Paseo 内置文件面板看到构建耗时图表。自定义 `score` 也能打开并切换排序。类型检查和 8 项测试通过。

## 市场复审修订

2026-12-07。在官方 Paseo 0.19.1 桌面重开同一条 Codex 演示回复。修订前自动挂载 1 个 HTML 框。修订后卡片可见，点击前挂载的预览框为 0。点击「用 Paseo 打开」后，内置文件面板显示图表，切换缓存筛选后平均值从 3 分 06 秒变为 1 分 44 秒。新版市场截图取自实际文件面板。

重放 5 个历史卡片，点击前的预览框为 0。Stash 文件面板显示 8 项和选中项的 OID。取消丢弃后 8 项保留，恢复后显示「已恢复，Stash 记录已保留。」两组 `score` 数据各自打开，第一组可从 Ari、Bea 排序为 Bea、Ari，第二组仍显示 Yun、Tao。每个面板都可返回原对话。类型检查和 8 项测试通过。

在官方 Paseo 0.18.2 桌面重放 4 个历史卡片，点击前的预览框为 0。通过 Paseo 的 Markdown 文件链接打开 Stash 和自定义 `score`，两个文件都进入内置文件面板。点击评分列可在 Lee、Sam 和 Sam、Lee 之间切换。

## 首版验收

2026-12-04。插件版本 `0.1.0`，真实模型会话使用 Codex。核查宿主为本机 Paseo 0.18.2 和官方签名的 macOS Paseo 0.19.1。两个宿主均连接各自独立的 daemon home。手机真机仍待验收。

| 项目 | 操作和观测 |
| --- | --- |
| 干净安装 | 在没有开发依赖的目录解包 `npm pack` 产物，用 0.19.1 官方 CLI 安装。插件返回 `running`。本次打包产物 SHA-256 为 `5ae952082690cbde77cba25609baed22237eee5c0aa7649c689058264cbe737a`。0.18.2 也用官方 CLI 直接安装了项目目录。 |
| Stash 原位及文件面板 | 真实 Codex 回复保留三个私用区分隔符。0.18.2 桌面原位显示 8 项，选中后显示 40 位 OID。进入丢弃确认再点取消，8 项和原选择保留。点击恢复得到「已恢复，Stash 记录已保留。」0.19.1 的「用 Paseo 打开」也在宿主文件面板显示同一文件并实际完成恢复。 |
| 设置和 Agent | 在真实设置页保存 `note-card`，先验证与另一写入者冲突时旧草稿得到提示，重开编辑后保存成功。真实 Paseo Codex 使用 `paseo.visualize_rules` 和 `paseo.visualize_save_rule` 保存了自己编写的 `score` 渲染器。独立运行的 Codex CLI 另行创建 `external-note` 及其 HTML 文件。0.19.1 打开由真实 Codex 生成的混合回复后，「Uppercase」按钮成功转换文本。 |
| 同一 daemon 跨工作区更新 | 0.19.1 的第二个工作区用 Paseo Agent 工具编辑既有 `score` 规则和 HTML。GitTree 已打开的旧回复出现新版标题，第二个工作区的旧回复也显示新版，且各自表格数据保留。随后用独立 `codex exec` 修改 `external-note` 的规则和组件文件。已打开的第二个工作区收到新版，「Uppercase」仍能转换文本。返回 GitTree 的旧回复可见同一新版标题。 |
| 自定义排序及多实例 | 0.18.2 桌面原位显示两份 `score`。点击一份后顺序为 Lin、Mira、Ada，另一份的 Noah、Iris 与 `aria-sort=none` 保留。0.19.1 用最终打包产物打开真实 Codex 的两组评分，原位排序的一份从 Ari、Bea 变为 Bea、Ari，另一份保持 Yun、Tao。之前也通过真实 daemon 生成含这两组数据的独立 HTML 文件，分别在 0.19.1 的宿主文件面板打开，排序结果相同，两个页面均能回到原对话。 |
| 正文、流式与插件共存 | 0.19.1 同一回复按顺序展示 Stash、`score` 和 `external-note`，标题前后正文和中间粗体保留。另一次真实 Codex 输出由 SDK 订阅捕获 34 段，标记在第 4 段打开、第 16 段闭合，此后还有 18 段，完成后可从历史读取。又在 0.18.2 的真实回复仍在追加正文时选择 `stash@{2}`，回复结束后选中状态和 8 项列表均保留。同开一个测试用时间线插件，仅命中测试插件的消息显示其卡片，仅命中 Visualize 的消息由 Visualize 渲染。双命中回复由 Visualize 认领，保留对方触发文字。 |
| Better Paseo 共存 | 在 0.18.2 隔离桌面加载用户安装的同版 Better Paseo 并开启 **Plugin markdown for replies**，历史助理回复显示原始 `visualize` 标记。关闭该开关，同一对话恢复 3 个 Stash 预览和 1 个 `score` 组件。主 daemon 通过官方插件设置 RPC 保存同一开关，复读确认仅 `assistantMarkdown` 改为 `false`。用截图对应的原始 Codex 回复重放主 daemon 的预览请求，返回可内嵌的 Stash HTML。 |
| 规则实时生效与重连 | 0.18.2 保持同一对话和已加载历史时停用 `score`，两份组件消失且原 Markdown 围栏文本可见。重新启用后立即恢复。0.19.1 停止 daemon 后在本机将 `score` 改为停用，同一对话在 daemon 启动和客户端重连后自动收回 `score`，相邻 `external-note` 保留。在线重新启用后原对话恢复 `score`。 |
| 窄屏组件 | 在 0.19.1 桌面将两个原位预览的实际宽度缩到 390 像素。Stash 可选中并恢复，排序表格点击后顺序变为 Bea、Ari。这项检查使用桌面客户端。 |
| 文件读取范围 | 同一 Stash 文件在 GitTree 工作区自动显示，在另一个工作区显示「用 Paseo 打开」。0.18.2 手动打开宿主文件面板可见 8 项，返回后依然显示手动入口。添加样例目录时已打开的旧回复立即出现预览。移除目录后 iframe 消失。工作区内指向外部 HTML 的符号链接保留手动入口。找不到文件和无法读取分别有提示，三种情形均保留前后正文。 |
| 自动检查 | `npm run check` 通过类型检查和 7 项测试。用例覆盖块匹配、共享规则及保存冲突、最后有效版本恢复、隔离文档数据和文件真实路径。 |

快速自动化桌面验收时，Paseo 文件面板在应用处于前台时才观察文件。检测到后台窗口持续显示「Loading file...」后，将隔离测试窗口切到前台复测并完成实际交互。

在签名版 Paseo 0.19.1 桌面分别模拟浅色与深色系统偏好。Stash 原位预览的对话框底色和文字随偏好切换，Paseo 文件面板的两张截图均呈浅色，逐像素一致。两处都保留样例自己的布局和交互。Lucide 图标位置留空，背景没有 Codex 包装层的点阵。截图及像素记录 `stash-appearance-evidence.json` 保存在隔离测试目录。

## 重跑命令

从仓库根目录执行。第二段的 `fixture_dir` 与 `paseo_home` 应指向本次隔离的解包目录和 daemon home。

    npm ci
    npm run check
    npm pack --pack-destination "$fixture_dir"

    mkdir -p "$fixture_dir/packed"
    tar -xzf "$fixture_dir/paseo-visualize-0.1.0.tgz" -C "$fixture_dir/packed" --strip-components=1
    paseo daemon status --home "$paseo_home" --json
    paseo plugin add --home "$paseo_home" "$fixture_dir/packed" --json
    paseo plugin ls --home "$paseo_home" paseo-visualize --json

验收时用 `paseo run --home "$paseo_home" --provider codex --cwd "$workspace" --no-wait --json "$prompt"` 创建真实会话。用 `paseo logs --home "$paseo_home" "$agent_id" --tail 20 --json` 确认源消息。让 Agent 写 `score` 规则需要在对应的隔离 daemon 启用 `daemon.mcp.injectIntoAgents`，让新会话通过自己的 Paseo 工具保存。[Paseo 工具注入配置](https://github.com/getpaseo/paseo/blob/7762ce06398a365a31befd507da9319d0175b6b6/public-docs/mcp.md#configuration)

## 手机真机待验

当前没有可操作的真机。本机 Xcode Command Line Tools 未提供 `simctl` 或 `devicectl`，也未发现已连接的 iOS 或 Android 测试设备。

已完成手机端文件面板的数据链路预检。用 Paseo SDK 0.18.2 的 `clientType: "mobile"` 连接装有最终打包产物的 0.19.1 隔离 daemon。订阅 `rules.watch` 后收到 4 条规则。从真实 Codex 历史提取 Stash 引用和两组 `score` 数据，经 daemon 的文件订阅及读取接口取得 14,548 字节的原始 Stash 文件，并得到两份分别携带对应数据的 HTML。用 0.19.1 官方面板解析代码核对，三个文件都选中 `builtin:html`，应用预览策略后仍保留各自的脚本和数据。应用内渲染、触控和返回操作待真机确认。[文件面板匹配](https://github.com/getpaseo/paseo/blob/a9a803be528e84971cfd31ea960f9bd9c1ee2c6d/packages/app/src/file-panels/resolve.ts) · [原生 HTML 面板](https://github.com/getpaseo/paseo/blob/a9a803be528e84971cfd31ea960f9bd9c1ee2c6d/packages/app/src/file-panels/html-preview.tsx)

隔离环境留在 `/private/tmp/paseo-visualize-acceptance.xhvp9N`，此前的真实历史存放在其中的 `daemon19`。daemon 监听本机回环地址，Relay 仍关闭。设备可用时，从该目录启动 daemon，再执行官方配对命令。选择启用 Relay 后，从手机 Paseo 扫描命令打印的二维码。[Paseo 配对流程](https://github.com/getpaseo/paseo/blob/a9a803be528e84971cfd31ea960f9bd9c1ee2c6d/public-docs/connectivity.md#paseo-relay)

    cd /private/tmp/paseo-visualize-acceptance.xhvp9N
    paseo_test_cli="$PWD/release-0.19.1/Paseo.app/Contents/Resources/bin/paseo"
    "$paseo_test_cli" daemon start --home "$PWD/daemon19" --timeout 25
    "$paseo_test_cli" daemon pair --home "$PWD/daemon19"

连接后直接打开 GitTree 工作区的 `Visualize · Mixed fixtures` 历史。若 Paseo 提示加载插件客户端代码，确认来源为本次隔离安装即可继续。先在尚未打开插件设置页时验证历史回复出现 `visualize` 和 `score` 组件。从 Stash 回复进入 Paseo 文件面板，检查 8 项加载、选择、取消丢弃、恢复和返回原对话。再打开同一对话末尾的两组 `score`，点击其中一份的排序并核对另一份的数据独立。在手机断开期间从桌面改一条规则，重连后核对已加载回复和新打开的历史是否采用最新配置。记录手机系统与 Paseo 版本、操作结果和时间。

隔离 daemon 启动后，可以用 `node --disable-warning=ExperimentalWarning mobile-preflight.mjs` 重跑文件预检。脚本和结果 `mobile-preflight-result.json` 与既有测试记录同目录。
