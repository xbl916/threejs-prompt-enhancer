# DSH 3D 制作台 0.1.4 · 预览版

登录 DSH Web，点击左侧 **3D 制作台**。制作台在当前窗口的主面板打开，可直接切回聊天。兼容[两个中文 Skill](../README.md)，跟随 DSH 默认模型。仅管理从制作台发起的任务。

- 数字为当前工作目录内等待中、运行中、已暂停和需处理的任务总数。已通过的任务不计入，零条隐藏，超过 99 显示 99+，悬停查看实际数量。
- 页面可见时约每 3 秒更新一次。请求只返回数量。关闭面板不会停止后台任务，切换面板前请先将草稿加入队列或另存。
- 找不到按钮时检查侧栏「更多」中的固定选项。原有同源路径 `/threejs-studio` 仍可独立访问，无需新增端口。

## 进度怎么看

制作台以任务为首页。左侧切换任务，右侧查看当前步骤。拆分规划完成后才显示模块总数。每个模块都要经历独立制作、独立验收和回装对照，所有模块通过后执行最终验收。阶段条显示当前步骤，不估算剩余时间。

请求卡片显示本轮耗时、正文字符数和最近回传时间。尚未收到流式内容时显示等待。正文字符数与 token 数不同。高级设置放在新建任务弹窗内，仅影响新任务。已有任务暂停或中断后，可单独调整上限再继续。工作日志按浏览器本地时间显示。

### 实时查看拆分规划与截断原因

0.1.4 开始记录新请求。打开任务的 **模型回传**，默认跟随最新请求，按约 400 毫秒的间隔增量读取。可选某次「拆分规划」回看，取消自动跟随可停在某一段。两栏分别显示 DSH 提供的推理文本和正文，按纯文本展示，可分别复制。只有正文用于解析规划和构建。旧版未保存的内容无法补回。

- 请求上限是制作台传给 DSH 的 maxTokens。输入文本字符数包括系统说明和当前用户消息，不含图片。推理与正文字数按 JS 字符串长度显示，均不能换算为精确 token。
- 输入、输出和推理 token 取自 DSH 的 usage 事件，通常在请求结束时到达。rc.3 的 [pi-ai 适配器](https://github.com/deepseek-ai/deepseek-harness/blob/6ad8a335721917716107748dce832d918432e839/packages/llm/llm-pi-ai/src/stream.ts) 把推理并入输出，可能没有独立推理计数。未报告不等于零。模型没有单独返回推理时，左栏为空，不会从正文猜测或还原。
- max-tokens 表示模型服务报告长度受限。先看是否只有推理、正文是否重复，或者 JSON 是否在某个模块中间截断。若报告的输出明显低于请求上限，核对代理、模型服务端的单次生成限制和剩余上下文。服务端未报告用量时，无法只凭结束原因确认实际消耗。
- 请求结束、被暂停或截断时，在对应任务目录中写入独立的 `*.stream.json`。异常断电时可能丢失正在运行的请求。审查、规划和返修分开记录。仅在可信私有环境使用，同一制作台的登录用户可查看这些记录，请按任务目录一起管理和清理。

## 直接交给 DSH 安装或升级

```text
请在当前 Web profile 的 DSH 宿主环境安装 https://github.com/xbl916/threejs-prompt-enhancer 的 dsh-threejs-studio。
读取仓库根说明和 dsh-threejs-studio/README.md。核对当前版本、现有两个技能的位置与 DSH 默认模型。保留现有配置、旧插件和作品的备份。按文档升级两套技能，在插件子目录运行 npm install、npm test 和 npm pack。使用当前 profile 的 plugin_manager 检查并安装生成的本地 tgz 绝对路径，确保该插件已启用，保留其他插件和现有任务，不改 DSH 源码。直接跟随 DSH 默认提供方、模型和推理强度。不要填写固定模型名，不要新增提供方，不要修改 DSH 默认模型或设置模型锁。若已有管理员限制冲突请报告。若需要重新加载，先保存工作并说明影响。
重载 Web profile 并刷新前端，核对左侧「3D 制作台」、未完成计数、站内打开、模型选择和真实图片输入，用下文小样完成一次真实推理。反馈实际入口、版本、各阶段结果及尚未验证的项目。测试失败时保留错误及日志，不要把模拟测试当作真机通过。
```

## 手动操作

在 DSH 实际运行的系统或容器中，以相同的用户操作。需要匹配 rc.3 的 Node.js、npm、Git、Bash、Chromium 和浏览器系统库。安装需要下载依赖，已缓存时可以使用本地包。运行时复用 DSH 的模型和附件服务，无需新的模型密钥。

1. 在持久化目录克隆仓库。已有工作副本先检查本地修改，在干净分支上用 `git pull --ff-only` 更新。下例按默认目录安装，已有自定义技能路径时替换 ROOT。两个安装脚本的备份和依赖复用见[根目录安装说明](../README.md)。
   
```bash
set -eu
git clone https://github.com/xbl916/threejs-prompt-enhancer.git
cd threejs-prompt-enhancer
ROOT="${DSH_HOME:-$HOME/.dsh}/skills"
bash install.sh "$ROOT" --update
bash threejs-visual-reviewer/install.sh "$ROOT" --update
cd dsh-threejs-studio
npm install --no-audit --no-fund
DSH_THREE_SKILLS="$ROOT" npm test
archive=$(npm pack --silent --ignore-scripts)
printf '%s/%s\n' "$PWD" "$archive"
```

2. 将最后打印的 **tgz 绝对路径** 交给当前 Web profile 的插件管理器检查、安装并启用。升级也使用新的本地包，保留上一版 tgz。确保加载了包内 cordis.patch.yml 中的 threejs-studio 行。按宿主提示重新加载或重启。不要把整个仓库当作 npm 包。
3. 登录 Web 后刷新页面，点击左侧「3D 制作台」。404 时检查激活记录、Web profile、反代是否转发该路径并保留 Host。核对面板显示的提供方、模型和推理强度是否与 DSH 默认设置一致。确认该模型支持多图输入。
4. 回滚时暂停队列，从同一 profile 禁用或移除插件并重载，需要时重装备份包。任务目录另行备份，卸载插件不会主动删除任务。

### 从旧版本升级

暂停运行中的任务，备份当前 profile 配置、旧 tgz 和任务目录。只升级制作台时，在干净的仓库根目录执行以下命令，已有两个技能无需重装。自定义技能路径请保留原值。

```bash
set -eu
git pull --ff-only
cd dsh-threejs-studio
npm install --no-audit --no-fund
DSH_THREE_SKILLS="${DSH_THREE_SKILLS:-${DSH_HOME:-$HOME/.dsh}/skills}" npm test
archive=$(npm pack --silent --ignore-scripts)
printf '%s/%s\n' "$PWD" "$archive"
```

按上面第 2 步安装新 tgz 并确认启用。不要删除任务目录。新版本的 Web 客户端在包内，单独更新 Skill 或复制 index.js 都无法增加侧栏入口。

若 pnpm 报 `ERR_PNPM_IGNORED_BUILDS` 并指向 esbuild，可在同一终端使用以下备用安装命令。默认 Web profile 名为 web。命令跳过安装脚本，需要平台对应的 esbuild 可选依赖可用。

```bash
dsh plugin --profile web add "$PWD/$archive" --ignore-scripts
```

CLI 的 add 只负责安装依赖。仍需在插件管理器中启用 dsh-threejs-studio，确保当前 profile 的 dsh.profile.bundles 包含它，然后重新加载 Web 服务并强制刷新浏览器。可用 `dsh web --dump-config | grep threejs-studio` 检查注册。若 esbuild 缺少平台二进制文件，先核对可选依赖及系统架构，再运行测试。

**排查**　直接路径正常但面板为空时，检查反向代理是否拦截同源嵌入，或覆盖了 CSP、设置了 X-Frame-Options DENY。保持 DSH 和插件同源。不要关闭认证或开放跨域嵌入。

### 模型跟随策略

从 0.1.1 起，制作台直接读取 [DSH 的默认模型服务](https://github.com/deepseek-ai/deepseek-harness/blob/6ad8a335721917716107748dce832d918432e839/packages/core/agent-default-model/src/index.ts) 的 `currentSelection()`。网页独立于聊天会话，单个会话的临时覆盖只有在写入默认设置时才影响制作台。未指定推理强度时沿用提供方默认值。

- 页面每 2.5 秒刷新默认值。新建和排队任务在实际开工时读取，运行中固定本轮选择。要在中途换模型，暂停任务、修改 DSH 默认值，确认面板更新后继续。之前通过的模块继续保留。
- 旧版 settings.json 中的提供方和模型自动忽略。历史任务仍显示原记录，恢复时重新读取 DSH。默认模型缺失或与管理员限制冲突时停止，绝不回退到其他提供方。
- 需求、代码和图片会发往任务开工或恢复时的默认模型。若需完全本地处理，请确保 DSH 默认提供方为本地服务，切换外部服务前先暂停排队任务。

### 宿主进程环境变量

|变量|作用|
|---|---|
|DSH_THREE_ROOT|持久化任务目录，默认在 DSH_HOME 下的 threejs-studio，未设 DSH_HOME 时使用 ~/.dsh/threejs-studio|
|DSH_THREE_SKILLS|两个技能的共同父目录，默认同上根目录的 skills。也支持已给审查器安装依赖的仓库根目录|
|DSH_THREE_PROVIDER|可选的管理员限制。只允许匹配此 ID 的 DSH 默认提供方，通常留空|
|DSH_THREE_MODEL|可选的管理员限制。只允许匹配此名称的默认模型，通常留空|
|REVIEW_CHROMIUM|可选，浏览器可执行文件绝对路径|
|REVIEW_SOFTWARE|无可用 GPU 的可信测试环境可设 1 使用 SwiftShader|

路径建议使用没有符号链接的绝对路径。应将变量设在运行 DSH 的进程环境，当前终端临时 export 不会改变已运行容器。所有登录该服务的用户共享任务、图片和操作权限。仅适合可信私有环境。提示词、源代码、回复和图片会保存在本地，并按任务请求送往所选提供方。浏览器会执行生成或导入的 JS，应使用低权限隔离环境，勿导入不可信项目。定期清理已备份的旧任务，停服后以完整任务目录为单位处理。

## 第一次使用

点击右上角「新建任务」，选择新建作品。建议先用以下需求验证真实模型能否完成多图对照。

> 制作一个离线可旋转的陶瓷手冲壶与胡桃木托盘。两者独立建模后组合。以米为单位，壶身宽约 0.14 米，托盘宽约 0.32 米。重点审查壶把内侧负空间、壶嘴开口、釉面高光和壶底接触。造型和配色自由设计。

点击「加入串行队列」。查看任务书目标、已回装数量、每轮截图、检查明细、返修建议与日志。检查实际截图与模型描述是否对应。若出现 max-tokens 或 length，选择「调整上限」，按模型能力设置本任务的单次输出上限，点击「保存并继续」。此操作会重做未完成步骤，不会从截断字符处续写。若仍中断，请核对服务端上限。缺少图像或返回格式错误时检查 DSH 的视觉支持和模型日志。暂停会中断当前请求，继续时复用已锁定阶段，未完成的一轮可重新拍摄。重启后中断任务需手动继续。只有通过且文件指纹一致才能下载 scene.html。

- 规划和专项任务书读取增强器。每次制作请求只带接口约定、当前模块目标、任务书和必要返修依据。浏览器运行统一 Three.js 场景，模型不获得 shell。以可独立展示的实体划分 1–15 组，源于审查器单轮最多 32 个机位的限制。没有固定资产清单、预设风格或帧率门槛。
- 独立版、逐步回装和最终 HTML 都执行真实浏览器检查。每个模块以独立版代码原样回装。主视图和前后斜视图逐张交给视觉模型。回装时对照新增模块，终验对照所有模块，使用同机位独立图作为第二张输入。判定失败或未看清、结构失败或未知均阻止通过。警告交给模型综合复核。
- 返修沿用原规划尺寸。终验失败可回退到受影响的模块并重做后续部分。返修次数控制每个模块和最终回退的自动尝试，手动继续可再次执行。脚本无法保证模型真的看懂图片，模型自定尺寸也可能不合理。重要比例建议明确对象 name、轴和范围并填写额外规则，额外规则在最终组合或只读复验时执行。
- 工作目录的 jobs/任务ID 下保存 state.json、各独立请求及 r1、r2 等轮次。可在轮次中检查 build.json、audit/audit.json、images/art.json 和通过后的 decision.json。插件直接调用 review、scene-inspector、art、stage，自己管理队列和构建清单，兼容 esbuild 压缩。修改已锁定文件会导致复核或下载失败。

## 只读复验已有作品

把自包含文件复制为工作目录下的 `imports/demo/index.html`。也可以放 `imports/demo/src/main.js`、其他相对 JS 模块和 `imports/demo/template.html`，模板的内联 script 内应只有一个 `/*__BUNDLE__*/` 占位。二者同时存在优先使用 index.html。支持内置 three 和 three/addons/，不执行旧项目的构建脚本。目录名以英文字母开头，最多 37 个字母、数字、下划线或短横线。

刷新页面选择「只读复验」。默认拍主画面，可传[审查器](../threejs-visual-reviewer/README.md)支持的机位计划数组。旧 HTML 需要能被审查器读取场景，指定状态和时间时还需对应测试钩子。检查失败会保留报告，原项目需自行修改后复验。示例规则仅适用于该作品已经约定的部件和尺寸。

```json
{"dimensions":[{"object":"train_nose","axis":"z","min":12.5,"max":14}]}
```

## 验证范围

对照 [DSH rc.3 源码](https://github.com/deepseek-ai/deepseek-harness/tree/6ad8a335721917716107748dce832d918432e839/packages) 的 host/webserver、llm/llm、attachment/attachment、boot/plugin-manager 和 bundle/web-app。插件使用登录路由、独立消息、附件与流式响应。没有修改 DSH 核心或拦截普通聊天。

`npm test` 用模拟宿主和固定模型响应，实际执行 esbuild、Chromium、检查脚本、跨阶段图片配对、页面交互、旧配置迁移和恢复时换模。可选运行 `node test.mjs /原始海之终站解压目录`，测试指定尺寸能否阻止错误放行。仓库不含私人项目。以下记录使用模拟的全通过视觉回答，反映程序检查结果，不代表审美评分。

|输入|结果|
|---|---|
|盒体与底座|首次宽度错误，修正后通过两个独立阶段、两次回装和终验，8 对局部图|
|海之终站第 6 版|源码重打包与原 HTML 的 SHA-256 一致。指定壳体约束下实测 7.02 米，拦截|
|train-a.html|6 项失败，涉及开孔重叠和越界|
|train-final.html|14 项失败，含 NaN 位移和开孔问题|
|ocean-lighting-b.html|2 项失败，涉及几何索引和深度预处理|

0.1.2 在隔离的 DSH 0.3.0-rc.3 Web 实例安装 tgz 并激活，使用 Chromium 验证了左侧按钮、同源主面板、计数从 1 更新为 2、切换面板及返回。测试使用本地任务样本和缺失输入的只读复验，未调用外部模型。未连接个人部署的 Qwen4，实际视觉判断与生成质量仍需本地验证。

前端参考 [自媒体工作台 2.7.2](https://www.npmjs.com/package/dsh-media-desk/v/2.7.2) 的双端包形式，按 [rc.3 侧栏接口](https://github.com/deepseek-ai/deepseek-harness/blob/6ad8a335721917716107748dce832d918432e839/packages/client/ui-sidebar/src/client/contract/slots.ts) 注册 sidebar.panellist、sidebar.panellist.trailing 和 main。无需修改 DSH 本体。

0.1.4 另以真实 DSH rc.3 Web、pi-ai 和本机模拟流式端点验证了推理增量、正文截断、用量和 max-tokens 结束原因。测试端点返回的 token 数是模拟数据。
