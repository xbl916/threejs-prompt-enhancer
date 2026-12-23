# Three.js Visual Reviewer · DSH 中文视觉审查

用项目本地的 HTML 或回环 HTTP 页面生成证据。Node.js 负责启动 Chromium、截图、像素统计、基准比较、输入回放与文件核对。DSH 用当前视觉模型阅读 PNG，给出画面评价。不会另起推理服务，也不需要 OpenAI、Gemini 等服务密钥。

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
