# Three.js 中文提示词增强 · DSH

把一句创意、已有提示词或可见参考帧，改写成能直接交给编码智能体的中文任务。默认只输出提示词。**运行只需 [SKILL.md](SKILL.md)**，无需 npm、Python、第三方生成 API 或额外密钥。使用 DSH 当前模型，模型本身是否联网取决于你的配置。

## 复制给 DSH 安装

在要使用的项目根目录开启 DSH，发送下段文字。若想让所有项目生效，把“当前项目”改成“当前用户的 dshHome/skills”。

> 请把 https://github.com/xbl916/threejs-prompt-enhancer 安装为当前项目的 DSH 文件系统技能。先确认当前项目根目录，读取仓库根目录 SKILL.md，核对 name 和 description。仅将该文件放到项目根目录下 .dsh/skills/threejs-prompt-enhancer/SKILL.md。若是用户级安装，改用实际 dshHome 下的 skills/threejs-prompt-enhancer/SKILL.md。若目标已存在，先比较，相同就跳过，不同则先备份到技能扫描目录之外。不要安装 npm 包、修改模型配置或添加 API Key。报告绝对路径，核对文件内容，尝试用 skill 工具加载 threejs-prompt-enhancer。若目录暂未刷新，请说明需要新会话验证，不要把复制成功当作已加载。

## 手动安装或断网安装

从 GitHub 获取源码，或者把 ZIP 解压到技能目录以外。下面命令适用于 Linux / Docker，在 DSH 执行宿主中运行。容器内请使用 DSH 实际用户和已持久化的项目目录。

```bash
git clone --depth 1 https://github.com/xbl916/threejs-prompt-enhancer.git
```

在目标项目根目录运行。离线时跳过克隆，把 src 改为解压后 SKILL.md 的绝对路径。

```bash
(
  set -eu
  src="$PWD/threejs-prompt-enhancer/SKILL.md"
  root="$PWD/.dsh/skills"
  dest="$root/threejs-prompt-enhancer"
  test -f "$src"
  grep -qx 'name: threejs-prompt-enhancer' "$src"
  mkdir -p "$root"
  mkdir "$dest" || { echo "目标已存在或不可创建，停止以免覆盖"; exit 1; }
  cp "$src" "$dest/SKILL.md"
  cmp "$src" "$dest/SKILL.md"
  printf '安装文件已核对 %s\n' "$dest/SKILL.md"
)
```

- **用户级**安装把 root 换为实际的 `<dshHome>/skills`，常见为 `$HOME/.dsh/skills`。自定义配置先核实 dshHome。不要复制进 node_modules。
- **验证**时在同一项目新建会话，发送下方测试句，检查工具记录中是否加载了同名技能。若未发现，检查目录是否多套一层、项目根与容器挂载是否正确、技能工具是否启用。必要时重新启动 DSH。项目同名项优先于用户项。参见 [DSH 技能发现文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/skills.zh.md)。
- **更新**时先比较新旧文件，把旧文件备份到扫描目录外，再替换 SKILL.md。**卸载**时将对应技能文件夹移出扫描目录，开新会话验证。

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
