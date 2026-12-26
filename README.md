# Three.js 原生多智能体制作 · DSH rc.3

在 DSH 原生聊天里直接描述想做的作品，无需先打开制作台。主智能体规划共同的空间与美术约定，再分配单独的设计、制作和验收任务。最后由主智能体复用原始源码装配、统一光影，检查离线 HTML。

|组件|职责|
|---|---|
|[threejs-director](threejs-director/SKILL.md)|主级拆分与等待、自动生成各模块 TASK.md、记录进度、验收和回装|
|[threejs-prompt-enhancer](SKILL.md)|保留完整 26 章，支持独立资产、全局渲染、单人创作|
|[threejs-visual-reviewer](threejs-visual-reviewer/README.md)|Chromium 截图、几何与渲染检查、逐图复核及成品对照|
|[3D 制作台 0.3.0](dsh-threejs-studio/README.md)|可选的左侧只读监控台，任务角标、截图、迭代记录与可选源码|

## 复制给 DSH 从 GitHub 升级

> 请从 https://github.com/xbl916/threejs-prompt-enhancer 的 main 分支克隆全新副本到技能扫描目录外，阅读根 README 和 dsh-threejs-studio/README.md。核对当前 DSH_HOME、Web profile、现有技能位置及旧任务。备份原配置、旧插件和作品，保留其余指令及插件。按原生模式执行 bash install-native.sh，安装或升级全部三个技能并合并 DSH_HOME/AGENTS.md 的自动触发规则。旧审查器依赖与锁文件一致时可复用。运行导演测试、监控台测试并用 npm pack 打包。确认旧版没有正在运行的任务后，用当前 Web profile 的插件管理器安装并启用 0.3.0 本地包。不要修改 DSH 本体源码、提供方、默认模型、推理或权限设置。不要自动迁移、删除或重跑旧作品。验证三个技能、入口标记和侧栏，报告 Git 提交、备份路径、测试结果及需重新加载的步骤。

## 安装与升级

适用于 Linux / Docker，使用运行 DSH 的账号与环境。要求 Git、Bash、GNU 文件工具、diffutils、Node 和 npm。审查器使用 Playwright、pngjs 和 Chromium。首次安装需要获取依赖及浏览器，创作过程沿用 DSH 自身模型服务。截图复核需要模型支持图像输入。

```bash
set -e
WORK=$(mktemp -d)
git clone --depth 1 --branch main https://github.com/xbl916/threejs-prompt-enhancer.git "$WORK/src"
cd "$WORK/src"
git rev-parse HEAD
bash install-native.sh
node threejs-director/test.cjs
```

默认将三个技能放在 `${DSH_HOME:-$HOME/.dsh}/skills`，在同一 DSH_HOME 的 AGENTS.md 中仅维护带标记的入口，并为已修改的文件和技能目录留备份。自定义技能父目录用 DSH_THREE_SKILLS 指向 **DSH 实际扫描的绝对路径**。三个技能必须放在同一层。只想让某个项目自动触发时，首次安装用 `bash install-native.sh /绝对路径/项目根目录` 代替默认命令，技能仍按上述目录安装。曾启用全局规则时需先移除全局标记块。

- 升级可执行同一命令。已有依赖和锁文件完全匹配时可用 `REVIEW_REUSE_DEPS=1 bash install-native.sh`。安装器分步切换，遇错停止，修复后重跑。自备浏览器可先设置 REVIEW_CHROMIUM 绝对路径。无 GPU 测试可设置 REVIEW_SOFTWARE=1。
- [安装或升级辅助监控台](dsh-threejs-studio/README.md#安装与升级)。0.2.x 的旧任务不会迁移，旧文件原地保留。仅使用原生聊天可不装插件。
- 回滚时先暂停新任务，用输出的备份恢复对应技能。仅删除 AGENTS.md 中 threejs-director:start 至 threejs-director:end 的整段标记及内容，保留后续人工编辑。首次安装可移走新增技能目录。恢复原插件包并按宿主提示重新加载。

## 开始创作

新开 DSH **标准模式**会话，选择可写工作区。直接输入例如「做一个能旋转观察的玻璃温室微缩景观，傍晚，叶片近看有细脉，交付双击能开的单个 HTML」。无需写尺寸、模块、机位或命令。只要求优化提示词、讨论技术或审查现有页面不会按规则启动整个制作流程。明确禁止代理时遵从用户限制。

入口是 DSH 读取的常驻指令，模型决定是否执行工具调用。它不劫持每条消息，不能强制所有模型遵循规则。若只得到计划，检查 AGENTS.md 是否被截断、三个技能是否可见、当前预设是否有 skill、subagent、文件、命令和看图权限。可在对话中明确要求使用 /threejs-director。项目与工具权限仍由宿主控制。

## 运行与恢复

导演在每个作品根创建 scene-contract.json、.director.json、modules 和 dist。每个子级读取自己的 TASK.md，生成 enhanced-prompt.md、model.js、preview.tpl.html 和 plan.json。包装器把相同工厂函数嵌入独立预览及 integration.tpl.html 的唯一占位符中。最终输出 dist/index.html。每轮 runs/序号 留下证据，旧轮不覆盖。文件约定与完整命令见[导演](threejs-director/SKILL.md)。

```bash
# 从作品根目录执行。实际路径按安装目录调整。
D="${DSH_THREE_SKILLS:-${DSH_HOME:-$HOME/.dsh}/skills}/threejs-director/director.cjs"
node "$D" status
# 完成后核验模块、原始代码、最终页、证据和判定
node "$D" verify
```

在原对话说「继续上次任务，只返工指定模块，保留已通过的其他模块」。截图中断先确认对应浏览器与任务均已退出，再执行 `node "$D" recover 模块id "中断原因"`，重新 start。意外终止留下 .director.lock 时，先确认没有写进程再移走空锁目录。不同智能体共享项目文件，目录分工与哈希校验不等于系统级隔离。仅运行可信项目。

## 验证范围

导演自测覆盖缺少增强稿、过早回装、源码变化、工厂漏执行、缺回装对照、图片篡改和局部返工。旧作回归使用实验 A、B、最终电车和《海之终站》第 6 版，另用旧工程电车与天空进行独立渲染及回装。测试素材不随仓库发布。DSH rc.3 Web 用模拟模型验证原生聊天、委派、技能加载、完成通知和监控。截图与浏览器实际执行，测试判定使用固定样本，未验证特定模型的自主决策或美术质量。实际图像可读性、锚点和遮挡仍需逐图核对。

## 单独使用原有两个技能

以下为手动单智能体模式与专业技术参考，不需要与导演流程重复建档。

## 26 章版 · 核心模块独立制作、逐项验收再回装

[复制升级指令](#复制给-dsh-从-github-升级) · [通用检测用法](threejs-visual-reviewer/README.md#场景检查和六向取景)

同一个智能体先确定主画面与尺度，再独立制作主资产。每块检查后立即放回总场景，校准接触、遮挡和光影；完成一块再继续下一块。最后用实际打包文件复查。简单单体不强制拆分。中间模块不改变单 HTML 的交付要求。默认不设帧率或设备预算。

```text
/threejs-prompt-enhancer /threejs-visual-reviewer
请先增强再制作并精修一座日式海边小站，交付可离线双击的单 HTML。海水最重要，列车和花树要耐得住近看。按模块逐次回装。给关键部件唯一的检查 ID，按场景实际单位写尺寸和接触规则。用 scene-inspector 检查几何和装配，用真实多角度截图复核美术，保留初审，修后按原机位重拍。不要参考本机其他项目，不使用子代理。
```

```text
/threejs-visual-reviewer
只审查当前项目的 index.html，不改作品。读取已暴露的场景接口，检查非有限坐标、门窗开口、支承与渲染管线。若有可用对象就按其真实名称规划辅助机位。对缺接口或证据不足的项目标为未验证，再用原截图流程查看主画面和近景。
```

## 让 DSH 分阶段制作

复杂新作采用 [工作流管理与阶段验收](threejs-visual-reviewer/README.md#工作流管理与阶段验收)。安装后可在新对话直接使用以下指令，将示例题目替换为自己的需求。只想扩写时保留增强器一个命令，明确“只写总稿与各核心模块独立任务书”。

```text
/threejs-prompt-enhancer /threejs-visual-reviewer
先增强再制作一座山顶观测站。穹顶、望远镜和云海都允许近看，最终交付单个离线 HTML。允许中间工作文件，禁止参考其他项目，不用子代理。
以每个核心模块作为独立委托，给出总设计、共享约定和模块专项任务书。执行 workflow.cjs 建档、独立预览、看图评审、逐块回装与最终核验。每块都使用正式实现。按原需求处理失败项并复拍，禁止以全景替代局部验收。保留设计自由，交付时区分实测与未测。
```

批次记录默认留在项目工作目录，只有最终打包文件随作品交付。脚本要求计划、实现源码和可逐字核对的自包含 HTML，使用已安装的本地 Chromium 与当前 DSH 看图能力。没有适用接口时说明未验证范围，不补造历史记录。阶段管理不能替代审美判断。简单单体或局部修复可沿用原轻量流程。

## 设计方向与多样性

默认给出一个完整方向。用户指定多版时，分别写清共性、变化和能看出区别的角度。延续系列可以保持相同轮廓。没有授权的旧稿时不读取其他项目，也不保证跨会话自动去重。要求明显区别于上次时，给出允许参考的旧图或简述上次特征和希望改变的部分。

|可直接交给 DSH 的任务|验收重点|
|---|---|
|/threejs-prompt-enhancer 只扩写。设计两款复古电车，年代、轨距和涂装一致，车头与门窗布局明显不同。|两版有不同体块和开口节奏，不能只换颜色。新车型不套旧实验的 train 参数。|
|/threejs-prompt-enhancer 设计一套单色悬浮雕塑，正交静帧，无地面。|从负空间和重心建立构图，不补底座、地平线或运动。|
|/threejs-prompt-enhancer 设计一片可近看的雨林，蕨叶和藤本是主角。|区分羽片、叶轴、攀附路径与生境，不套开花乔木模板。|
|/threejs-prompt-enhancer 只调整既有产品图的照明，轮廓和材质不动。|锁定造型、机位和固有色，比较反光范围及暗部层次。|
|/threejs-visual-reviewer 对照我提供的两版台灯，只看图评审。要求保留底座，改变灯臂的折叠方式。|指出可见的轴点、连接和收纳差异，只有展开图时不声称已验证全程。|

使用 [双版本对照](threejs-visual-reviewer/README.md#双版本对照) 记录可见差异。脚本核对截图与结论是否对应，审美与结构判断由当前视觉模型完成。上述任务可用作升级后在本地模型上的试题。

## 美术优先版

默认不设置设备性能指标。用户只要提示词时保留创作自由。要求生成和复核时，增强器继续执行原始交付，审查器按主画面、局部结构及关键动态取证。美术判断由当前 DSH 视觉模型完成，scripts/art.cjs 负责检查截图与结论的对应关系。无需额外推理服务。首次安装审查器需要 npm 依赖及 Chromium，离线环境需已有本地缓存和浏览器。升级前保留旧目录。

在新对话试用以下指令。第一次只看增强稿，通过后再做耗时的生成。

- 只优化提示词。做一个可贴近看的海边车站，浅海最重要，花树精细，允许自由设计。检查是否保留主次，写清浅海与枝花的近景验收，避免硬塞精确时刻、相机坐标与帧率。
- 只优化提示词。做低多边形桌面盆栽，固定镜头，明确要球形树冠。检查是否尊重用户的例外，避免强制写实花瓣和海水。
- 先增强再制作并复查。制作离线单 HTML 花箱，侧面也能看见花茎。检查实际看图记录与侧面证据。没有图时必须标未验证。

## 精细建模模式

描述可见的目标即可，增强器会按题材组合第 09–26 章。审查器按需补看侧后方、树冠逆光、货架近景或灯光变化前后。只用增强器也能获得这些设计要求，不需要安装审查器。更新增强器运行根目录安装脚本，若要同步新版审查清单，两个安装脚本都要运行。

|试用指令|判断增强是否到位|
|---|---|
|只扩写提示词。制作能绕到背面的屋顶花园，树下有修枝工具，绘本质感。|明确植物根部、树池承重、可见主枝、工具摆放和背面构造。不会擅自添加商店或雨夜。|
|只扩写提示词。做一座林间溪谷沙盘，沟岸密林，桥面无遮挡。|给出针叶树轮廓变体、枝尖下垂、林窗、禁种区、草叶和水岸过渡。|
|只扩写提示词。做写实的深夜小店，雨中能从街上看清里面卖什么，进店能看清机器。|有透窗视线、包装正侧印刷、设备接口、雨棚落点、灯源和积水的成对检查。|

## 如何配合

### 美术优先，直接制作并复核

```text
/threejs-prompt-enhancer /threejs-visual-reviewer
请先增强再制作可自由探索的海边小站，交付离线单 HTML。通透浅海优先，近看花树与站台也要精细，布局自定。使用真实默认镜头、树下逆光和花箱斜侧近景复查。用 read_image 看图，按审查器要求填写并检查 art.json。若花叶成块，追到几何生成函数修正，复拍近景和全景。未看见的部分标未验证。
```

下例只适用于主动指定精确时间和回放的任务。普通场景无需额外实现时间接口。

### 指定时间的循环与回归

```text
/threejs-prompt-enhancer /threejs-visual-reviewer
请先增强需求，再实现并迭代。用 Three.js 制作 8 秒无缝循环的海上灯塔，固定机位，光束扫过湿岩。交付完全离线单 HTML。先确认本地 Three.js 可内联。
实现时按审查器 README 提供可暂停和按秒定位的测试接口，不改变正常播放。检查 0、2、4、7.97 秒及竖屏关键帧。每次用独立证据目录，使用 read_image 实际看图，对照设计验收。最多修复三轮，达标就停。报告前后对比、未验证项和最终 HTML 路径。
```

### 只检查已有作品，不改代码

```text
/threejs-visual-reviewer
检查当前项目的 index.html，桌面和手机视口都要看。用本地截图和 read_image 评估裁切、纵深、光照和过曝，分开报告自动检测与看图发现的问题。不要修改作品，不要添加测试接口。
```

### 只增强提示词

```text
/threejs-prompt-enhancer
固定镜头，8 秒海面循环，只有月光和灯塔光束。输出完整中文技术提示词，不写代码。
```

如果客户端只识别一个斜杠命令，可分两轮调用，第一轮明确要求增强后实现，第二轮调用审查器并指定输出文件。普通页面无需改造即可截图；精确时间、状态和游戏进度断言需要作品提供接口。[查看审查器命令、计划 JSON 和接口要求](threejs-visual-reviewer/README.md)。

## 原单文件增强器说明

把一句创意、旧提示词、截图或可见视频帧，改写成可交给编码智能体的中文规格。默认只生成提示词，明确要求后才编码或迭代。使用当前模型，无需额外生成 API、密钥或 npm 包。

**仅使用增强器时只安装 [SKILL.md](SKILL.md)。** 前六章专业内容已内嵌，另有二十章专项补充。DSH 加载技能正文时即可获得这些内容，无需再发起六次文件读取。代价是每次载入正文都需要容纳整份文本。仓库内的 [references](references/) 仅保留为历史校对副本，修改技能以 SKILL.md 为准。

### 只安装或升级增强器

> 请把 https://github.com/xbl916/threejs-prompt-enhancer 的 main 分支单文件增强器安装到当前用户的 DSH 全局技能目录。先确认实际执行宿主、用户和 dshHome，在技能目录外克隆仓库，检查 install.sh 后运行 bash install.sh "<实际 dshHome>/skills" --update，把括号内的路径替换为真实路径。若无法运行 Bash，先把旧的同名目录备份到扫描目录外，再新建 threejs-prompt-enhancer 目录，只复制仓库根目录的 SKILL.md。核对安装文件与仓库逐字节一致，包含 01 至 26 章和文件尾标记。检查项目级同名旧版是否遮蔽全局版，若有请报告位置。不要安装 references、第三方插件或改动模型配置。报告安装路径、备份位置和实际验证结果。

### 单独安装增强器及回退

Linux / Docker 使用 DSH 实际执行用户，在技能扫描目录外克隆仓库。脚本需要 Bash、GNU 文件工具和 diffutils，不联网。

```bash
git clone --depth 1 --branch main https://github.com/xbl916/threejs-prompt-enhancer.git
cd threejs-prompt-enhancer
# 用户级示例。若自定义 dshHome，替换为真实的 skills 目录
bash install.sh "$HOME/.dsh/skills" --update
```

- 仅当前项目安装时，在项目根目录运行 `bash /仓库绝对路径/install.sh "$PWD/.dsh/skills" --update`。项目级与用户级选一个。容器内确认目录已持久化。
- 路径参数指向技能根，脚本自动追加 `threejs-prompt-enhancer/SKILL.md`。相同内容跳过，不传 `--update` 时遇到不同内容会停止。升级将旧目录连同原来的 references 和自定义文件一起移到扫描目录上一级的 `threejs-backup.*/`，不会把旧附件重新装回去。
- 手动复制时，确保技能目录下只有一个 SKILL.md。回退时将新版移出扫描目录，然后把备份下的原同名文件夹移回。卸载只需移出该技能目录。
- 在目标项目新开会话。若加载的仍为多文件版，先核对项目级同名项、执行宿主和容器挂载，再视情况重启 DSH。参见 [DSH rc.3 加载源码](https://github.com/deepseek-ai/deepseek-harness/blob/6ad8a335721917716107748dce832d918432e839/packages/skill/skill/src/index.ts#L185-L230)。

## 验证正文是否完整

把下面两行放在同一条新的 DSH 消息中。

```text
/threejs-prompt-enhancer
只做加载自检。仅根据本次注入的技能正文，分别列出编号章节的完整标题、最后一章第 4 条的首句和文件末尾的 HTML 注释。不要调用 read、shell 或联网工具。不可见的内容请标为未见。
```

应看到二十六个编号标题，第 26 章第 4 条以“只交付用户要求的成品。”开头，末尾注释为 `<!-- threejs-prompt-enhancer:single-file:end -->`。这项测试用于检查模型能否看到结尾。文件是否完整要用 cmp 或哈希核对。此版超过 50 KiB，DSH 0.3.0-rc.3 的普通 read 默认有单次字节上限。建议用斜杠命令加载技能正文，不要用一次 read 判断文件是否完整。如果文件正确但模型看不到结尾，检查实际加载路径、工具返回长度与上下文压缩记录。不要仅凭模型回答认定安装成功。

## 内置章节

|编号|主题|重点|
|---|---|---|
|01|运镜与取景|从占屏比例计算距离，区分变焦和推进，处理竖屏裁切|
|02|几何与光照|像素预算、PBR 配方、阴影纹素密度、GLB 骨架与资源|
|03|Shader 与 VFX|双相流场、深度软化、体积积分、拖尾翻面、HDR 异常|
|04|渲染管线|后端兼容、后处理顺序、GPU 内存估算、帧时定位|
|05|动画与交互|时间步、骨骼相位、接触事件、拾取、暂停与重置|
|06|视觉复盘|控制变量、对比帧、问题归因和最小修复|
|07|专项技术|资产压缩与导出、标签、XR、空间坐标、音频响应、R3F、部署|
|08|测试与证据|画布检测、状态回执、截图比对、自动试玩与证据核验|
|09|微缩空间|布局表、支撑与挂点、四面陈设、共享地形和水流|
|10|植被|阔叶和针叶骨架、叶脉、生态分布、风场与远距覆盖|
|11|商品与设备|包装几何、印刷图集、机器结构和货架视线|
|12|雨夜光照|冷暖曝光、湿润度、动态倒影和降雨联动|
|13|工业与载具|截面、门窗开孔、机械装配|
|14|环境光影|主光、反弹、深度通道和输出验证|
|15|分块制作|共享锚点、独立预览、逐块回装|
|16|几何检测|实际顶点、矩阵、拓扑、检测边界|
|17|真实尺度|通行、操作、活动路径|
|18|自主精修|初审、复拍、回归与交付|
|19|自主设计|选择设计方向和创作范围|
|20|对象分析|从形成原理选择建模方式|
|21|避免模板化|区分结构差异和系列共性|
|22|设计评审|按用户目标取证和改进|
|23|递归拆解|独立任务书与依赖|
|24|独立工作台|隔离预览与正式实现|
|25|阶段验收|证据、返修和版本锁定|
|26|集成与交付|回装对照与打包复验|


## 试用

> 调用 threejs-prompt-enhancer，只输出中文提示词。做一个 12 秒无缝循环的海上灯塔，固定镜头，雨夜，灯光扫过礁石，完全离线单 HTML。

期望输出如下，具体措辞由模型决定。

> 制作 12 秒循环的 Three.js 雨夜灯塔。镜头锁定，禁止平移、摇晃和变焦。建议初值为灯塔高占画面 45%，立在右侧三分线，左下留一道浅水礁沟，让观众在光束到来前先看到暗色缺口。用锥台、环形检修道、细栏杆和玻璃灯室构成轮廓，湿岩顶面出现窄亮边，背光面保留冷灰层次。
>
> 令相位为 2π × (t mod 12) / 12，灯头匀速转一圈。0 秒朝海，3 秒擦过近礁，6 秒掠向镜头，9 秒转向背坡。用同一方向向量驱动聚光灯、雾中光束和礁石亮斑，光束掠过镜头时限制曝光，仍能辨认栏杆。雨丝按固定种子分批循环，波浪用整数倍周期叠加。缩小窗口只调整取景范围，保持机位。
>
> 将本地 Three.js 与程序化素材内联到一个 HTML，断网打开，无 CDN 和远程请求。低档先降低雾采样，再减少雨丝，保留扫光。检查第 3 秒亮斑与光束对齐，第 6 秒灯室未泛白，比较 0 秒和 12 秒的波峰与灯向，并连续播放两轮检查接缝。

### 其他用法及预期

| 输入 | 应看到的结果 |
| --- | --- |
| 用 threejs-prompt-enhancer 精简到 180 字，白瓷杯静物，不要动画 | 保留静帧，讲清杯口厚度、釉面高光与接触阴影，无时间轴 |
| 根据这三张时间戳截图反推运镜，只改提示词 | 分开标记观察与推断，给出机位、遮挡和转场，不虚构帧间事件 |
| 复盘这张截图，金属像塑料，只给修改段 | 先检查环境反射、粗糙度和高光形状，指定同机位对比方法 |
| 增强后实现，并用本地浏览器迭代两轮 | 先定规格，再编码和验证。没有浏览器时列出未测项 |
| 参考这个无法访问的视频链接 | 请求关键帧或文字描述，不声称已观看 |

技能本身不包含 Three.js 库或视频解码器。生成提示词无需本地 Three.js。真正制作离线 HTML 时，编码环境需要有可内联的库文件。参考图与视频分析取决于宿主能提供的帧及模型视觉能力。

## 上游复核范围与未移植的功能

本项目把适用于中文提示词的做法写成独立说明。以下是核对的上游版本，链接固定到对应提交。范围限于相关技能与配套实现，未对所有仓库做穷尽审计，以下记录针对原增强器，审查器的测试由其独立自检覆盖。

- [CloudAI-X/threejs-skills · bf10113d](https://github.com/CloudAI-X/threejs-skills/tree/bf10113d5eacc3cbf3332c3e9f0dd55ffe70b146/skills) 核对 18 个技能入口。上一轮遗漏的方向包括资产管线、导出、标签、R3F、WebXR、音频和物理专项。以技术要求和常见失误的形式补入第 07 章。
- [majidmanzarpour/threejs-game-skills · def2d5b2](https://github.com/majidmanzarpour/threejs-game-skills/tree/def2d5b2525bde4cfc1a4f4be33049f7a09c60c9/skills) 补查脚手架、测试模板、检查脚本与清单。把适用的验收方法写入第 08 章。
- [cesartevisual/threejs-skills · b7d31cb4](https://github.com/cesartevisual/threejs-skills/tree/b7d31cb4a05806ace4143fb33f840e51fc871827/skills) 核对 26 个技能入口及其中链接的 8 份参考资料，补充部署、可访问性、空间数据、版本迁移和解码器交付。没有引入外部建模工具。
- [marcmarti9/agentit · 61618934](https://github.com/marcmarti9/agentit/tree/616189340168e7589b2603853bcf701305daf108/skills/threejs-spatial-experiences) 核对空间体验技能，补充游览返回、焦点恢复与非三维降级。未引入整个 Agentit 工作流。
- [devenkhatri/everything-claude-code · 7dfdbe0b](https://github.com/devenkhatri/everything-claude-code/tree/7dfdbe0b1704a79669a6e24e2dbe76433caf5795/skills/prompt-optimizer) 核对通用提示词优化技能，吸收任务范围、缺失条件和交付检查。未引入 ECC 安装、自动化钩子或模型选择器。

### 自动化脚本

单文件增强器仍只提供提示词规则。可选的视觉审查器已移植画布检查、证据核验、视觉回归和输入回放。详见[脚本与许可说明](threejs-visual-reviewer/README.md#来源)。未引入凭据探测、外部素材服务或 Vite 工程生成器。

## 设计参考

中文规则与示例独立编写，借鉴以下项目的设计思路，运行时不加载这些仓库或它们的脚本。

- [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) 与 [cesartevisual/threejs-skills](https://github.com/cesartevisual/threejs-skills) 的渲染、相机和性能分工
- [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) 的美术指导与画面验收
- [threejs-spatial-experiences](https://www.skills.sh/marcmarti9/agentit/threejs-spatial-experiences) 的视线路径和空间叙事
- [prompt-optimizer](https://www.skills.sh/devenkhatri/everything-claude-code/prompt-optimizer) 的约束提取和可复制输出

### 便于对照的技术出处

- [Three.js 渲染性能](https://github.com/CloudAI-X/threejs-skills/blob/main/skills/threejs-performance/SKILL.md) 和 [后处理](https://github.com/CloudAI-X/threejs-skills/blob/main/skills/threejs-postprocessing/SKILL.md) 用于核对测量指标、pass 顺序和颜色转换。
- [特效源码目录](https://github.com/majidmanzarpour/threejs-game-skills/tree/main/skills/threejs-aaa-vfx-builder/assets/vfx-kit) 中的 VfxGeometry.ts、VfxShaders.ts、ProceduralVfxTextures.ts、ImpactPostPass.ts 和 VfxTimeline.ts 分别提供动态带状几何、深度、流场、屏幕投影与事件时序的参考。这里只保留独立编写的中文技术说明，不随包分发这些实现。
- [视觉验收规则](https://github.com/majidmanzarpour/threejs-game-skills/blob/main/skills/threejs-aaa-graphics-builder/references/visual-scorecard.md) 与 [局部测试方法](https://github.com/majidmanzarpour/threejs-game-skills/blob/main/skills/threejs-qa-release/references/visual-test-harness.md) 用于设计按证据复盘的流程。
- [相机](https://github.com/cesartevisual/threejs-skills/blob/main/skills/threejs-scene/SKILL.md)、[物理](https://github.com/cesartevisual/threejs-skills/blob/main/skills/threejs-physics/SKILL.md)、[空间设计](https://github.com/marcmarti9/agentit/blob/main/skills/threejs-spatial-experiences/SKILL.md)、[提示词优化](https://github.com/devenkhatri/everything-claude-code/blob/main/skills/prompt-optimizer/SKILL.md) 用于补充约束、诊断与镜头方法。外部链接仅供阅读，具体 API 以实现项目实际安装的修订为准。
