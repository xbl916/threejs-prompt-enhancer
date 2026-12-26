# Three.js Visual Reviewer · DSH 中文视觉审查

用项目本地的 HTML 或回环 HTTP 页面生成证据。Node.js 负责启动 Chromium、截图、像素统计、基准比较、输入回放与文件核对。DSH 用当前视觉模型阅读 PNG，给出画面评价。不会另起推理服务，也不需要 OpenAI、Gemini 等服务密钥。

## 配合 3D 制作台 0.2.0

[插件安装与升级](../dsh-threejs-studio/README.md)需同步升级两套技能。制作台按模块类型调用已有的几何、画面、回放及阶段检查。场景检查也识别点云、线段和精灵，验证位置与索引时不会把它们的连续顶点误当成三角形。独立运行审查器的命令保持原样。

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

## 工作流管理与阶段验收

适用于可信、自包含 HTML 的分阶段开发，Node.js 20+，用已安装的浏览器和本地视觉模型，不添加推理服务。只评审现成作品可直接跳到下方单轮检查。单一执行者顺序操作，不要并发修改同一个工作区。下列路径均相对项目，ROOT 是原技能父目录。脚本不替你建模、写提示词或生成审美结论。

### 1. 建档

先自行编写 plan.json。下面以一个核心模块演示最短完整流程。多模块在 modules 内追加对象，按依赖排序，后项可用 "needs":["seat"] 指定需要已回装的前项。用英文、数字、下划线和短横线组成 ID，开头用字母或数字，最长 63 位，模块不要取名 final。模块数、视图和判断标准由任务决定。

```json
{
  "master":"展示一把木质方凳，保留四腿之间的负空间",
  "contract":"米制、Y 向上，平台顶面为零，凳子根节点命名为 seat",
  "modules":[{
    "id":"seat","brief":"独立制作四腿与座面，检查承重和连接",
    "solo":{"goal":"座面厚度和四腿间隙清晰","views":["main"],
      "rules":{"dimensions":[{"object":"seat","axis":"x","min":1.2,"max":1.3}]}},
    "join":{"goal":"脚底和平台贴合，座面颜色保留","views":["main"]}
  }],
  "final":{"goal":"确认最终文件中的完整构图和方凳","views":["main"]}
}
```

rules 使用下文场景检查的通用配置，按阶段分别声明。默认检查 scene，正常项目需提供下文的调试接口。纯二维等无网格任务可在相应阶段写 "skip":"纯 Canvas 2D，没有三维网格" 并记录替代证据，不得同时声明 rules。需要动态采样时用 rules.motion 并提供 seek。其他几何检查默认冻结动画，画面取证另跑。计划一经初始化不再修改，变更需求时保留旧档，使用新的 W。

```bash
R="${ROOT:?请设置技能父目录}/threejs-visual-reviewer"
W="$PWD/work-01"
wf() { node "$R/scripts/workflow.cjs" "$@"; }
wf init "$W" plan.json
wf status "$W"
```

逐个补完 W/模块ID/PROMPT.md 的所有占位，写清该模块脱离总图也必须达到的效果、形成方法、失败征兆和复测条件。将正式实现保存为同目录 source.js。由开发者或 DSH 将该文件内容逐字内嵌到独立预览、该模块的回装页和最终 HTML，含末尾换行。允许用构建器生成这个文件再内嵌。必须真实调用同一实现，不能藏在注释里。脚本只检查文本存在，需人工核实运行路径。外部资源项目、改写源码的打包流程或只允许一个工作文件时，改用原截图流程并手工对照同样的阶段要求。

### 2. 采集与看图

准备实际可打开的预览和 shots.json，例如 `[{"id":"main","viewport":{"width":960,"height":600}}]`。views 只指定必拍 ID，改 ID 不会移动镜头。需要多角度时按后文的状态接口、实际操作和关键时间取景。可为各阶段分别写计划。独立和回装页必须不同，保留每一阶段的 HTML 文件路径和内容，后续总装另存文件。

```bash
wf capture "$W" seat.solo s1 preview.html shots.json
```

检查 W/runs/s1 下的 snapshot.html、模块快照、images、audit 和 decision.json。采集调用 review.cjs 和 scene-inspector.cjs，自动初始化 images/art.json，无需再运行 art init。运行错误返回 1，场景检查失败或未知返回 2，均要检查现场。只有成功取证后才可评审。每次重做换新批次，首次记录不覆盖。

1. 用 read_image 实际查看 images 中计划要求的 PNG。按照下文 art.cjs 规则填写每项 focus、region、observation、result 和失败时的 repair。
2. 检查 audit/audit.json 内适用项及警告。填写 decision.json，保留 goal，observation 写与任务对应的可见事实，preserve 写要保护的特征，limits 写警告依据与未覆盖范围，result 为 pass、fail 或 unseen。无显式检查项或使用 skip 时 limits 也要填写。未证实的关键目标不能通过。
3. 失败先修复，再用新批次重拍。保存每轮材料。通过后才执行 accept。每条 capture 和下一条 accept 之间均需重复上面的看图和填表过程。

```bash
wf accept "$W" s1
wf capture "$W" seat.join s2 integrated-seat.html shots.json
# 看图并填写 s2 的两份记录
wf accept "$W" s2
# 对其余模块依次完成 solo 与 join，再打包
wf capture "$W" final release1 dist/index.html shots.json
# 看图并填写 release1 的两份记录
wf accept "$W" release1
wf verify "$W"
```

status 给出进度和下一项，verify 在当前全部有效时返回 0，未完成返回 2，操作或文件错误返回 1。验收时核对当前代码、任务书、页面、上游批次、图像、读图记录和适用的几何结果。代码变化会令旧结论失效，按依赖重做。某轮修复失败不会自动删除已验收的旧版本。保留旧文件再决定是否恢复。人工同时检查未登记的着色器、资源、共享依赖和最终离线打开方式。状态文件是本地进度记录，不能抵御人为伪造，也不能证明视觉质量。

### 单轮验收与慢速静态取证

对旧项目可单独运行下列流程，批次目录要新建。使用本版脚本重新生成报告，旧几何报告没有 htmlHash。两个工具须读取同一份 HTML。遇到退出码非零要查看报告，不要让 shell 提前跳过后续诊断。

```bash
node "$R/scripts/review.cjs" --html index.html --out run1/images --plan shots.json
node "$R/scripts/art.cjs" init run1/images
# 实际看图并填写 run1/images/art.json
node "$R/scripts/scene-inspector.cjs" --html index.html --out run1/audit --freeze
node "$R/scripts/stage.cjs" index.html run1
```

stage 返回 0 表示本批已有的图像和检查记录通过，2 为失败、未决或证据不完整，1 为调用错误。只有使用 --profile train 生成的旧专项报告才给 stage 追加 train。单轮没有总体计划，无法判断漏拍、检查覆盖率或独立预览质量。适用时通过完整工作流指定必拍项。

对于持续 requestAnimationFrame 且本机渲染很慢的可信页面，可在 shots.json 的机位项加入 "stopAfterFrames":2，按浏览器动画回调的时间戳截停，仅用于静态诊断。可选 1 至 600，不与状态、时间、种子、输入步骤同用。该模式等待上限为 240 秒，不能保证是完整首帧，不能暂停定时器或证明动画正常。若页面不使用该回调或仍在加载，改用普通流程或页面自身接口。

## 双版本对照

当用户要求造型变体、同模换色、重新布光或其他可见变化时使用。单件审查沿用 art.cjs。只需外观保持不变时走原有 --baseline。不要跨设计套用像素阈值。无需新依赖或模型 API。

用 review.cjs 把两个版本分别拍到独立目录。选择可比较的截图，示例假定两个计划中都有 main 这个 id。R 指已安装的审查器目录，路径相对当前项目。先实际看两张图，记录各自的位置、轮廓或光色关系。下列命令之间需要编辑记录。

```bash
R="${ROOT:?请设置技能父目录}/threejs-visual-reviewer"
node "$R/scripts/design.cjs" init pair.json runs/a main runs/b main
# 填写 pair.json，再检查同一对图
node "$R/scripts/design.cjs" check pair.json runs/a main runs/b main
```

保留 left 与 right 原样。keep 填共同约束，conditions 写机位、状态、灯光等可比条件与未锁定因素。leftFact、rightFact 分别写两图的可见事实。target 填要求变化的一个维度，changed 是实际观察到变化的维度数组，没有变化填 []。支持 structure 结构、layout 布局、motion 动作、surface 表面配色、lighting 光照、camera 取景、other 其他。reason 解释结论，result 选 pass、fail 或 unseen，失败时 repair 写要修哪里和如何复测。多个变化目标分别记录。不同视点或连续帧需另建文件。init 拒绝覆盖旧记录。

例如同一把椅子要求改变支撑结构。若座面由蓝变红、腿的位置和形状未变，target 为 structure，changed 为 ["surface"]，应判 fail。若用户只要求改配色，同一证据在其余造型确实保持时可判 pass。若只看到座面，看不到腿，结构项填 unseen。即使目标变化成立，破坏必须保留的条件也应判 fail。

check 返回 0 表示通过记录一致性检查，1 表示证据或记录有误，2 表示失败或未确认。脚本复核批次、截图及声明，拒绝把相同 PNG 或未记录目标变化的结果标为通过。不同 PNG 本身不能证明不同造型。该工具不自动识别物体，不给原创性打分，也不会读取历史项目。若通用场景检查没有任何 findings，只代表没有报告异常，仍需看图和按需配置对象规则。

## 场景检查和六向取景

在项目目录运行。仅对可信、本地、所有资源已内联的 HTML 使用。脚本在独立 Chromium 页里读取场景，拦截其他文件和网络请求。没有推理 API。日常项目、相对资源或 HTTP 页面仍可走原有 review.cjs。脚本不会改写源文件，检查期间会在临时页面中改变相机或运动状态。

```bash
R="${ROOT:?请先设置实际技能父目录}/threejs-visual-reviewer"
node "$R/scripts/scene-inspector.cjs" --html ./index.html --out audit/first
# 有规则和主角时，用新的目录复核
node "$R/scripts/scene-inspector.cjs" --html ./index.html --out audit/second --config rules.json --shots
```

页面在**装配完成后**暴露对象。已有 APP._debug 或 __TERMINUS_DEBUG__ 可直接识别。新项目有选择地提供实际存在的字段，模块化 Three.js 在射线测试时需传 THREE。下例的 sampleAtSeconds 需替换为项目真实的绝对时间定位函数；没有时间接口就移除 seek 和配置中的 motion。

```js
cabinet.userData.audit = {id: 'cabinet', role: 'furniture'};
window.__THREE_AUDIT__ = {
  THREE, scene, camera, renderer, composer,
  async seek(t) {
    await sampleAtSeconds(t);
    scene.updateMatrixWorld(true);
  }
};
```

规则仅引用唯一的 Object3D.name 或 userData.audit.id。重复或不存在的标识均不能匹配。role 仅辅助解释。按真实场景替换下面所有名称及数值。示例是一个 Y 向上的展示柜，柜脚接触平台，门洞沿 Z 方向检测，开启动作中抽查门和把手旁的固定立柱。可删去不需要的字段。

```json
{
  "focus": "cabinet",
  "dimensions": [{"object":"cabinet","axis":"y","min":1.8,"max":2.3}],
  "contacts": [{"object":"foot","support":"base","tolerance":0.002}],
  "clearances": [{"object":"fixedFrame","axis":"z","from":1,"to":0,"lanes":[-0.2,0,0.2],"floor":0.05,"height":1.7,"step":0.01}],
  "motion": {"times":[0,0.25,0.5,0.75,1],"pairs":[["slidingDoor","post"]]}
}
```

- 坐标、尺寸、容差都用场景世界单位，时间为秒。dimensions 测世界轴对齐框的轴跨度。contacts 检查 XZ 投影相交与竖直间距，适于水平支承。斜面、凹面和旋转件需剖面复查。clearances 在各横向位置按高度采样，从 from 射向 to；沿 z 时 lanes 为 x，沿 x 时为 z。射线依赖材质面朝向，目标应只含需要检查的表面。motion 与 clearances 分开检测，需检查开态净空时让页面在该状态初始化或单独加载预览。motion 只标记采样时刻的包围盒重叠，不证明发生实体碰撞。
- 可选 --freeze 仅用于在脚本初始化阶段完成装配的静态诊断，临时禁止 requestAnimationFrame，不能同时跑 motion，也不能替代正常运行测试。可选 REVIEW_SOFTWARE=1 使用软件渲染排错。不要用它判断目标设备性能。
- audit.json 存放检查项、选择的对象、原始数值、错误和范围。cameras.json 是候选机位，不是 review.cjs 的 --plan 文件。focus 指定唯一可见主体后，透视相机按世界包围球规划六向取景，--shots 才实际导出辅助 PNG。只导出 WebGL 画布，可能被地面、屋顶或父级相机变换遮挡。带运动采样时取景为采样结束状态。正式视觉记录仍使用独立的 review.cjs 批次及 art.cjs。
- 输出目录必须全新。退出码 0 表示没有报告 FAIL 和 UNKNOWN，可能含 WARN；1 为运行、参数或写入错误；2 为场景中有 FAIL；3 为存在 UNKNOWN 且无 FAIL。未声明的约束不计入结果。不要把缺少检测对象或没有 composer 当作所有检查都通过。
- 旧电车复测可加 --profile train，限 X 沿轨道、Y 向上、Z 横向且中心为零、米制、含原 APP.doors 和对应命名组的两台转向架样例。测量 8 个车轮静态三角面与轨顶横向位置的关系，按截面采样估计轮缘水平间隙。测开门中心线的最长无阻挡段，rawHeight 保留单点命中，filteredHeight 忽略孤立采样并另报 WARN。minDoorHeight 默认 1.8 是该实验用假设，可在规则中修改，不是铁路标准。门扇位移按旧模型行程采样，真实按键和连续碰撞需另测。

|文件|主要证据与边界|
|---|---|
|scene-inspector.cjs|CLI、页面适配、层级路径、矩阵、实例、结果分级，运行其余六个模块|
|geometry-audit.cjs|顶点、索引、退化面、法线与保留 Shape 参数的轮廓相交。不能恢复已烘焙的洞口，不做任意网格全局自交证明|
|spatial-audit.cjs|尺寸、支承、净空射线和旧电车截面，依赖世界坐标与明确约束|
|material-audit.cjs|UV、贴图、透明写深度等风险，平铺与特效按材质用途复核|
|render-audit.cjs|灯光阴影、可见 pass 与临时探测的一次 composer 绘制，识别深度覆盖着色器与缺失深度附件组合，需复查自定义替代方案|
|motion-audit.cjs|项目 seek 采样及运动包围盒预警，旧电车额外检查开门净空和饰条遮挡|
|camera-planner.cjs|按实际主角、透视视角和画幅生成候选机位，检查近远裁剪风险|

检查基于 CPU 可见的几何与已暴露接口。蒙皮、着色器顶点位移、透明裁切、复杂实例与异步资源可能需要项目专用适配。自动检测不承担美术评价。已安装后执行 npm test 会用小型正反例覆盖新旧工具，无需下载用户实验文件。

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
- selector 可指定目标画布，默认取第一个 canvas，请用唯一的 CSS 选择器。每轮最多 32 个视图，普通视图最长约 45 秒（静态截停模式见上文）。建议先用 2–4 个实际有区分度的状态。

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

