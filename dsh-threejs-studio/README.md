# DSH 三维制作台 0.1.1 · 预览版

用于同一套 DSH、默认视觉模型和[两个中文 Skill](../README.md)的独立网页。登录 DSH Web 后，在同一域名和端口打开 `/threejs-studio`。任务从页面启动，普通聊天及其他工具的写文件行为不受干预。

## 直接交给 DSH 安装或升级

```text
请在当前 Web profile 的 DSH 宿主环境安装 https://github.com/xbl916/threejs-prompt-enhancer 的 dsh-threejs-studio。
读取仓库根说明和 dsh-threejs-studio/README.md。核对当前版本、现有两个技能的位置与 DSH 默认模型。保留现有配置、旧插件和作品的备份。按文档升级两套技能，在插件子目录运行 npm install、npm test 和 npm pack。使用当前 profile 的 plugin_manager 检查并安装生成的本地 tgz 绝对路径，仅启用这个插件。直接跟随 DSH 默认提供方、模型和推理强度。不要填写固定模型名，不要新增提供方，不要修改 DSH 默认模型或设置模型锁。若已有管理员限制冲突请报告。若需要重新加载，先保存工作并说明影响。
检查插件激活、登录后页面、模型选择和真实图片输入，用下文小样完成一次真实推理。反馈实际入口、版本、各阶段结果及尚未验证的项目。测试失败时保留错误及日志，不要把模拟测试当作真机通过。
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
3. 登录 Web 后打开上述路径。404 时检查激活记录、Web profile、反代是否转发该路径并保留 Host。核对面板显示的提供方、模型和推理强度是否与 DSH 默认设置一致。确认该模型支持多图输入。
4. 回滚时暂停队列，从同一 profile 禁用或移除插件并重载，需要时重装备份包。任务目录另行备份，卸载插件不会主动删除任务。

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

选择新建作品。建议先用以下需求验证真实模型能否完成多图对照。

> 制作一个离线可旋转的陶瓷手冲壶与胡桃木托盘。两者独立建模后组合。以米为单位，壶身宽约 0.14 米，托盘宽约 0.32 米。重点审查壶把内侧负空间、壶嘴开口、釉面高光和壶底接触。造型和配色自由设计。

点击「加入串行队列」。查看任务书目标、已回装数量、每轮截图、检查明细、返修建议与日志。检查实际截图与模型描述是否对应。若出现 length，增加单次输出上限后新建任务，同时核对服务端上限。缺少图像或返回格式错误时检查 DSH 的视觉支持和模型日志。暂停会中断当前请求，继续时复用已锁定阶段，未完成的一轮可重新拍摄。重启后中断任务需手动继续。只有通过且文件指纹一致才能下载 scene.html。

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

本次未接入真实 DSH 进程和本地 Qwen4。安装激活、视觉判断和最终画面质量需用实际宿主验证。
