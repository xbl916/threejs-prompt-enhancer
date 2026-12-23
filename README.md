# Three.js 中文提示词增强 · DSH 专业版

把一句创意、旧提示词、截图或可见视频帧，改写成能交给编码智能体的中文规格。默认只生成提示词，明确要求后才编码或迭代。使用 DSH 当前模型和本地文件，无需 npm、第三方生成 API 或密钥。模型本身是否联网取决于宿主设置。

**从旧版升级需要同时更新 [SKILL.md](SKILL.md) 和整个 references 目录。** 核心规则保留在入口，详细配方按题材读取。无需一次把所有内容放入上下文。

## 直接发给 DSH

> 请安装或升级 https://github.com/xbl916/threejs-prompt-enhancer 到当前用户的 DSH 全局技能目录。先确认实际 dshHome 和执行宿主，把仓库下载到技能目录外的临时位置。检查 install.sh 后，用 bash install.sh "实际的技能根目录绝对路径" --update 执行，替换引号内文字为 dshHome 下的 skills 路径，不要再追加技能名。若不支持 Bash，先在扫描目录外备份旧版本，再复制 SKILL.md 和整个 references 到 skills/threejs-prompt-enhancer/。不要改模型配置，不要安装 npm 依赖。核对入口和六个引用文件与仓库一致，检查项目中有无旧版遮蔽全局版。报告路径和备份位置，尝试用 skill 工具加载 threejs-prompt-enhancer 并读 references/effects.md。无法验证时说明原因，不要只凭文件存在声称已加载。

## 内容索引

|场景|专业参考|示例产出|
|---|---|---|
|从图或视频拆镜头|[运镜与取景](references/direction.md)|从占屏比例计算距离，区分变焦和推进，处理竖屏裁切|
|产品、建筑、机械|[几何与光照](references/surfaces.md)|像素预算、PBR 配方、阴影纹素密度、GLB 骨架与资源|
|水面、烟、粒子、能量|[Shader 与 VFX](references/effects.md)|双相流场、深度软化、体积积分、拖尾翻面、HDR 异常|
|物理、人物、操控|[动画与交互](references/motion.md)|时间步、骨骼相位、接触事件、射线拾取、暂停与重置|
|性能与离线交付|[渲染管线](references/runtime.md)|WebGL 与 WebGPU 的不同做法、后处理顺序、GPU 内存估算、帧时定位|
|画面不对或需要迭代|[视觉复盘与完整示例](references/review.md)|控制变量、对比帧、问题归因和最小修复|

## Linux / Docker 手动安装

在 DSH 实际执行宿主操作，确保目标目录持久化。联网时先在技能扫描目录以外克隆，离线时直接解压 ZIP。以下命令需要 Bash 和常见 GNU 文件工具。

```bash
git clone --depth 1 https://github.com/xbl916/threejs-prompt-enhancer.git
cd threejs-prompt-enhancer
# 用户级示例。自定义 dshHome 时请替换下面的路径。
bash install.sh "$HOME/.dsh/skills" --update
```

仅当前项目使用时改为在**目标项目根目录**运行 `bash /仓库绝对路径/install.sh`。有旧版时用 `bash /仓库绝对路径/install.sh "$PWD/.dsh/skills" --update`。两种范围选一个即可。

- 脚本不联网，只安装七份 Markdown 文件。内容一致则跳过，不传 `--update` 时拒绝替换不同内容。升级将整个旧目录移至技能根目录的上一级 threejs-backup.* 下，额外自定义文件请从备份中按需合并。回退时将新版移出扫描目录，再将备份内同名目录移回。卸载只需移出同名技能目录。
- 目录结构为 `<技能根>/threejs-prompt-enhancer/SKILL.md` 与 `<技能根>/threejs-prompt-enhancer/references/*.md`。不要嵌套两层仓库名，不要安装到 node_modules。容器内使用 DSH 实际用户。
- 在项目中新开会话。项目级同名项可能覆盖用户级，检查工具记录中的来源路径和本地读取权限。若无刷新，按需重新启动 DSH。参见 [DSH 技能发现文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/skills.zh.md)。

## 确认专业参考生效

> 调用 threejs-prompt-enhancer，详细模式。固定镜头拍 8 秒循环的海浪和贴着礁石的薄雾，单 HTML 完全离线。只给中文提示词，写清法线、循环、雾的交界和低档降级。

在 DSH 工具记录中检查是否加载本技能并读取 effects.md 等相关文件。输出应解释怎样让位移和法线同相、如何在 8 秒闭环、深度差如何处理岸边硬切、低档保留什么。只列出 Shader、Bloom 等名词不算通过。模型可能凭自身知识答对，确认加载以实际工具记录为准。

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
