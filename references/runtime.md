# 04 · 渲染管线、交付与性能诊断

## 先选后端，别把示例拼错

- 已有工程要查本地依赖、锁文件、THREE.REVISION 和实际后端。在纯提示词任务中把检查写给后续开发者，不声称已查。新项目默认 WebGLRenderer + WebGL2。固定核心和 addons 的同一修订，避免重复 Three 实例。离线内联后检查动态 import、字体、worker、WASM、sourceURL 以外的真实外链请求。不能用缓存命中证明离线。
- 自定义 WebGL ShaderMaterial 注入常用矩阵与属性，RawShaderMaterial 需自行声明。统一 GLSL 版本和输入输出语法，不重复声明内置量。动态参数改 uniform.value。改编译分支才重新编译。onBeforeCompile 补丁先断言目标 chunk 存在，结构变体需独立 customProgramCacheKey，避免不同材质串用。片元输出到线性中间缓冲时不提前编码。
- 仅用户需要时选 WebGPURenderer，先完成异步初始化，使用兼容的 NodeMaterial、TSL 和该修订的原生后处理。不要直接复用 WebGL ShaderMaterial、EffectComposer 或假设回落到 WebGL 后支持所有计算节点。计算着色器检查线程越界、缓冲区对齐与读写顺序。能力不足时提供解析运动或 CPU 低数量版本。
- 单个循环负责状态和渲染。WebGL 后处理示例为 RenderPass → 线性 HDR 特效与 Bloom → 可选 SMAA → OutputPass。若用要求 sRGB 的 FXAA，置于输出转换后，通常不叠加两种 AA。单独直出屏幕的自定义 Shader 按版本接入 tone mapping 和颜色转换。检查无二次 gamma、无额外 renderer.render 覆盖结果。后处理与画布分别确认实际绘制尺寸，避免重复乘 DPR。
- 泛光阈值选亮部不等于选择物体。严格指定物体时单独做辉光掩码，让遮挡物仍写深度，在线性空间加回原图。半浮点目标先试实际可渲染性与采样能力，失败则降为 LDR 并重新设计阈值。透明背景检查 alpha 与预乘边缘。关闭泛光仍要读出主体。

## 给出能证伪的性能判断

记录机器、实际后端、CSS 视口、绘制尺寸、DPR、质量档和测试段。预热与首帧分开。建议采样连续 10 秒，报告帧间隔中位数与 P95。60/30 FPS 对应约 16.7/33.3 ms 每帧。跨多 pass 的 WebGLRenderer.info 关闭 autoReset，每个逻辑帧只 reset 一次再汇总 calls、triangles、points、textures、geometries、programs。后两类资源计数不能直接换算驱动显存。CPU 提交耗时不代表 GPU 耗时；可用时异步读 GPU timer，丢弃 disjoint 样本。

|实验，固定同一帧和机位|可能瓶颈|修改与回归|
|---|---|---|
|绘制宽高各减半，耗时明显缩短|填充、透明叠绘或全屏采样|减少烟片覆盖、半分辨率雾、缩短光线步进。检查光晕边和细线|
|降分辨率无明显收益，隐藏重复物件后 calls 大减且帧时改善|提交或场景遍历|同几何同材质用 InstancedMesh，不同形体同材质评估 BatchedMesh，静态按空间块合并。更新实例矩阵后重算边界，检查剔除和拾取|
|首次触发新效果才掉帧|编译或贴图上传|提前准备典型材质变体，在支持时 compileAsync，再实际预热目标 pass。分别报首次与稳态|
|暂停模拟后恢复流畅|CPU 更新、碰撞或垃圾回收|复用向量和 typed arrays、空间分区，检查每帧对象分配和同步回读|
|反复开关场景后持续增长|对象生命周期|查事件、计时器、mixer、render target、纹理和共享引用。卸载只释放自己拥有且无人再用的对象，对比多轮稳定平台|

## 算出预算再降档

未压缩 RGBA8 2048² 单层约 16 MiB，全 mip 链约 21.3 MiB，下载文件大小无法代表 GPU 占用。1920×1080 两个 RGBA16F 颜色目标约 31.6 MiB，DPR 从 1 到 2 后约 126.6 MiB，未计深度、多采样和泛光分级。列出最贵的两项。动态画质可先尝试连续两秒超预算降一档，连续五秒有足够余量再升，每次只变一类参数并设冷却。保持用户锁定的主轮廓、镜头节奏和交互命中范围。
