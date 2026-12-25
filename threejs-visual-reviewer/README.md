# Three.js Visual Reviewer · DSH 中文视觉审查

用项目本地的 HTML 或回环 HTTP 页面生成证据。Node.js 负责启动 Chromium、截图、像素统计、基准比较、输入回放与文件核对。DSH 用当前视觉模型阅读 PNG，给出画面评价。不会另起推理服务，也不需要 OpenAI、Gemini 等服务密钥。

## 从 GitHub 升级

按[仓库根目录说明](../README.md)取得 main 最新副本并升级两个技能。仅更新审查器时，在新仓库根目录设置 ROOT 为原技能父目录。若旧版安装可信、package.json 与锁文件未变，且浏览器可用，执行以下命令复用本地依赖。

```bash
REVIEW_REUSE_DEPS=1 bash threejs-visual-reviewer/install.sh "${ROOT:?请设置技能父目录}" --update
```

复用模式会检查已有依赖并运行 Chromium 自检，不会自动转为在线安装。需要重装依赖时使用下方标准步骤。升级后在新会话用 /threejs-visual-reviewer 检查项目，确认 DSH 能读取实际图片。安装器通过不代表视觉模型已看图。

## 安装

在仓库根目录执行，Linux 或 Docker 内使用实际运行 DSH 的账号。需要 Node.js 20+、npm、Bash、GNU 文件工具和可运行 Chromium 的系统库。脚本使用锁文件，首次下载 npm 包和 Playwright 无头 Chromium，运行真实浏览器自检通过后才切换目录。若已有系统 Chromium，可在安装前设置 REVIEW_CHROMIUM 指向可执行文件的绝对路径，安装器会把路径保存在安装目录的 .chromium-path。不要把机器路径提交到 Git。安装后不会主动下载资源。

```bash
# 若使用自定义 dshHome，请替换为实际目录
ROOT="$HOME/.dsh/skills"
# 已有可用 Chromium 时可取消下一行注释
# export REVIEW_CHROMIUM=/usr/bin/chromium
bash threejs-visual-reviewer/install.sh "$ROOT" --update
R="$ROOT/threejs-visual-reviewer"
node "$R/scripts/selftest.cjs"
```

已有同名目录内容一致且自检通过时跳过，不同版本用 --update 在技能根的上一级备份。回退时将新版移出技能目录并恢复旧目录。安装测试不改变 DSH 或 vLLM 配置。Docker 请持久化技能根及浏览器缓存，或使用容器内已有的 Chromium。若依赖库缺失，依据启动错误核对浏览器及系统依赖。无可用 GPU 时可单次设置 REVIEW_SOFTWARE=1 请求软件渲染，只对可信本地内容使用。每次更换容器后重新自检。

## 不改页面即可用的检查

在作品目录执行。R 是上面的技能绝对路径。输出目录必须不存在，省略 --out 会在 review-runs 下创建唯一目录。

```bash
node "$R/scripts/review.cjs" --html ./index.html --out review-runs/v1
node "$R/scripts/review.cjs" --verify review-runs/v1
# 核验成功后，首次创建记录。已有记录不要重复初始化。
OUT=review-runs/v1
node "$R/scripts/art.cjs" init "$OUT"
# 在此停下，用 DSH 看图并按下文填写 art.json，之后再检查。
node "$R/scripts/art.cjs" check "$OUT"
# 已启动的本地项目，包含相对资源时使用这种方式
node "$R/scripts/review.cjs" --url http://127.0.0.1:5173/ --plan "$R/example.json" --out review-runs/dev
```

--html 在临时回环网页地址直接提供 HTML 内容，适合完全内嵌的单文件。它不等价于双击 file://，也不从磁盘取旁边的 JS、贴图或字体。--url 只接受回环 HTTP 地址，页面请求限制在同源，允许同主机端口的开发 WebSocket。外部 CDN 和 API 会被阻止并记录，Service Worker 禁用。只检查可信本地页面，浏览器路由限制不是安全沙箱。此工具不会自行启动项目服务器。默认桌面 1280×720、手机 390×844，DPR=1，手机为触屏视口模拟。建议页面声明 viewport 的 width=device-width, initial-scale=1。

## 可选的定帧、试玩与回归

下面的 plan.json 展示三个独立上下文。没有页面接口时可删除 seed、state、time 和 steps，用 waitMs 粗略等待加载。每个 id 仅用英文字母、数字、下划线和连字符，以字母或数字开头。

```json
[
  {"id":"front","state":"main","seed":42,"time":0},
  {"id":"peak","state":"main","seed":42,"time":4,"mobile":true},
  {"id":"move","state":"main","seed":42,"steps":[
    {"keys":["ArrowRight"],"ms":300,"expect":{"field":"player.x","op":"changed"}},
    {"click":[300,250],"expect":{"field":"score","op":"gte","value":1}}
  ]}
]
```

- 状态接口放在 window.__THREE_GAME_TEST_HOOKS__。seed(n) 应重置场景使用的随机源和已有随机实例。setState(name) 等资源和状态就绪后返回 {state:name}。setPausedForScreenshot(true) 冻结模拟但保持绘制。seek(seconds) 设置绝对时间、刷新动画与最终帧并返回 {time:seconds}。可另给 hideDebugUi(true)。均可异步。未实现的能力不能用假回执代替。
- 只要指定 seed、state 或 time，静态截图都需要暂停接口。输入回放保持模拟运行，不能与 time 同用。步骤支持 keys、click、tap、drag:[x1,y1,x2,y2]、wait:true 配合 ms。坐标为视口 CSS 像素。tap 需 mobile:true。每组步骤至少一个 expect，读取 window.__THREE_GAME_DIAGNOSTICS__ 中的点分字段，支持 eq、gte、lte 和相对初始值的 changed。断言优先用数值或布尔值，避免对动画帧号做无意义的断言。
- 可把 renderer.info.render 的 calls、triangles 和 renderer.info.memory 的 geometries、textures 写到 diagnostics 的 renderer 对象，作为预算提示。不要将整个 WebGLRenderer、循环引用或敏感内容放入诊断。多 pass 应先按逻辑帧汇总。没有接入时预算为 null。
- selector 可指定目标画布，默认取第一个 canvas，请用唯一的 CSS 选择器。每轮最多 32 个视图，单个视图最长约 45 秒。建议先用 2–4 个实际有区分度的状态。

```bash
node "$R/scripts/review.cjs" --html index.html --plan plan.json --out review-runs/base
# 确认基准符合设计，再在修改后执行
node "$R/scripts/review.cjs" --html index.html --plan plan.json --baseline review-runs/base --out review-runs/after
```

比较完全相同的计划。默认 RGBA 任一通道绝对差超过 20 计作改变，改变像素比例超过 1% 判回归失败。可在建立基准前按视图设置 tolerance 与 maxDiff。比较的是整个视口，包括 DOM。保持浏览器、后端、字体和状态一致。普通动画未锁时间时不要使用像素回归。合法的设计变化也会引起差异，需人工或视觉模型复核。

## 读懂输出

- 每个 id 有视口 PNG、可见画布矩形的 .canvas.png 和 JSON；回归另有 .diff.png，玫红表示变化。裁剪包含画布上方的 DOM 和背景，无法替代直接读取 GPU 附件。空白检测会误报有意纯色，也可能被 HUD 干扰。亮度、色彩熵、边缘密度只描述像素分布。
- inspectEdges 会列出需复查的边。四角颜色近似时，用首角估算背景，边上至少 2.5% 像素与其通道差超过 32 就提示接触。满屏构图可能是有意的，四角不一致时 edgeContact.known 为 false。空列表不代表一定没有裁切。
- manifest.json 记录批次、浏览器、计划、报告摘要。--verify 核对本批次、断言、状态、报告摘要、PNG 哈希和尺寸，拒绝失效证据。可发现文件缺失或被改动，不提供对恶意重写整批清单的认证。退出码 0 表示脚本检查通过，1 表示失败。失败时尽量留下现场，先看 errors；启动失败或超时时现场可能不完整。
- 通过 DSH 的 read_image 读取绝对路径 PNG。若当前 Qwen4 部署仅支持文本或工具没有返回图片，只给出自动检查结果和图片路径。无需把 API 地址、模型别名或访问密钥写入仓库。

## 来源

移植自 [Majid Manzarpour 的 threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills/tree/def2d5b2525bde4cfc1a4f4be33049f7a09c60c9/skills)，保留 [MIT 许可](LICENSE.upstream)。metrics.cjs 复用了 inspect-threejs-canvas.mjs 的指标与预算逻辑；review.cjs 面向离线单页重写了浏览器捕获流程；evidence.cjs 将 check_evidence.py 的清单检查迁移到 Node 并加入文件摘要；regression.cjs 把 visual-regression.template.ts 和 bot-playtest.template.ts 的状态准备、截图对照与输入断言改成命令行计划。未移植外部生成服务、凭据检测、脚手架或上游旧报告扫描。清单格式为本项目专用。

## 艺术验收与修复

以用户原始要求为准。增强稿添加的约束与原要求冲突时，先指出冲突，不能据此把好画面判坏。若未要求性能，不按任何固定帧率、绘制分辨率、设备档位或资源数量评分，也不根据无头运行速度建议自动降画质。保留正常的错误与卡死检查。

1. 先明确最重要的画面承诺和禁用项。截图计划覆盖真实开场、最容易暴露问题的近景和必要的动态前后状态，静物省略动态。区分打开即见的首帧、等待后的首张截图和人为选取的最佳帧。有加载动画时以第一次完整可见的场景为准，无法捕获时标未验证。主画面看主体识别、明暗重心、遮挡、远近、留白和地平线。若去掉界面和粒子就认不出主体，回查构图。
2. 逐个高优先对象判断结构、接触、材质和动态。先写画面位置与肉眼能看见的事实，再写推测。获准查看项目源码时沿对象、创建函数、几何、材质、变换、动画定位具体原因。找不到来源就标未知。不要按关键词、三角形数量或高光数量打分。
3. 使用本地截图脚本且 --verify 通过时，运行 `node "$R/scripts/art.cjs" init "$OUT"`，已有 art.json 就沿用。读图后只填本轮 art.json 中 focus（本图要检验的画面要求）、region（区域）、observation（可见事实）、result（pass、fail 或 unseen）与 repair（失败时写具体局部修复和复测角度）。保留原 id、hash 与 runId。任一必需观察项失败，该图 fail，证据不足且没有已知失败则 unseen。未实际收到图像只能 unseen。最后执行 `node "$R/scripts/art.cjs" check "$OUT"`。退出 2 为有失败或未看，1 为记录或证据异常，0 仅表示已列截图记录齐全且均标为通过。脚本无法判断是否真的看图，也不能发现计划漏拍。对照原始要求单列缺失的视角或动作，缺证据不得宣称整体合格。普通手工截图沿用同一判断，无需伪造清单。
4. 迭代时先修影响最大的一处。记录“保留什么、改哪段、预期看见什么、哪个角度会暴露回归”，修后同时复查问题特写与默认镜头。修好近景但破坏远景时继续调整。画面通过且必需功能正常才收尾。条件不足或连续修改无改善时报告具体遗留问题，避免盲目调参。

