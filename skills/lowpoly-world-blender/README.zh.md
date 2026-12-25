# lowpoly-world-blender（中文说明）

[English README](./README.md)

面向 **Blender（`bpy`）与 glTF 2.0（`.glb`）** 的开源 AI Agent Skill，沉淀自 [Lowpoly World](https://github.com/daftAI2026/lowpoly-world) 2,000+ 开源低多边形 3D 资产的**程序化建模、跨格式复验与纯净发布**全流程实战。

## 为什么做这个 Skill？

市面上常见的图生 3D / 网格生成 AI 往往输出杂乱无章的三角面泥团，比例失真、拓扑难改、UV 错乱。Lowpoly World 走的是另一条路：**让 AI 在 Blender 里用 Python（`bpy`/`bmesh`）按逻辑结构与大剪影程序化造出干净、可编辑的低模**，再通过确定性的跨格式质检，确保每一组 `.blend` + `.glb` 都能直接放进 Three.js、Unity、Godot 与 Web 展厅稳定运行。

本 Skill 采用严格的三层渐进式披露（`SKILL.md` 不足 120 行 + 6 份按需参考文档 + 2 个免占上下文 token 的可执行校验脚本），兼容 Claude Code、Codex、Antigravity、Amp、Cursor 等主流 Agent。

## 目录结构

```text
lowpoly-world-blender/
├── SKILL.md                             # 六阶段“造物 + 质检 + 发布”主流程与路由表（<120 行）
├── references/                          # 仅在遇到对应场景时按需加载
│   ├── lowpoly-modeling-style.md        # 剪影优先设计、逻辑分件、bpy/bmesh 造法、PBR 配色与面数预算
│   ├── geometry-topology.md             # 建模前意图合同、闭壳接合、端盖内埋、非流形、法线与共面重三角
│   ├── pbr-textures-uv.md               # 纯色 PBR 与全打包贴图双档规范、sRGB/Non-Color 与逐面角 UV
│   ├── gltf-export-animation.md         # Khronos maxIssues:0、静态与动画边界（禁 HOOK、限形态键、子帧校验）
│   ├── visual-qa-rendering.md           # 独立冷渲多视图、深浅背景 Alpha 复核、四路回归对比与诚实边界声明
│   └── packaging-privacy.md             # 公开三角色交付（.blend/.glb/cover.png）、去参考图/EXIF 与 SHA-256
├── scripts/                             # 可直接执行的确定性质检脚本
│   ├── validate_glb.cjs                 # Khronos gltf-validator 包装器（maxIssues: 0、禁止外链 URI）
│   └── blender_parity_audit.py          # Blender --disable-autoexec 单遍 5 位小数双端同构审计脚本
├── README.md
├── README.zh.md
└── LICENSE
```

## 快速开始

### 1. 安装为 Agent Skill

```bash
npx skills add daftAI2026/lowpoly-world --skill lowpoly-world-blender
```

（也可直接复制 `skills/lowpoly-world-blender` 到 `~/.agents/skills/lowpoly-world-blender` 或项目 `.claude/skills/lowpoly-world-blender`。）

### 2. 直接运行内置质检脚本

**Khronos glTF 2.0 零错警全量校验（`maxIssues: 0` 不截断）：**

```bash
npm install --no-save gltf-validator
node scripts/validate_glb.cjs path/to/model.glb
```

**Blender 冷启动双端 5 位小数同构审计（建议 Blender 5.0+）：**

```bash
blender --background --factory-startup --disable-autoexec \
  --python scripts/blender_parity_audit.py -- \
  --blend path/to/model.blend \
  --glb path/to/model.glb \
  --out audit.json
```

常用参数：
- `--allow-packed-textures`：允许带贴图的 Principled BSDF 材质（强制核验 `.blend` 与 `.glb` 双端所有贴图 `packed: true`）。
- `--allow-animation`：允许明确声明的有限动画件（仍强制要求 0 脚本/0 驱动/0 外链库、0 个 `HOOK` 等非 glTF 修改器、形态键总数 `<= 16`、静置态 5dp 几何一致）。
- `--max-shape-keys <N>`：自定义全场景形态键上限（默认 `16`）。

## 实拍案例库与相关链接

- **3D 在线展厅（2,000+ 开源资产）**：[Lowpoly World（Hugging Face Space）](https://daftai2026-lowpoly-world.static.hf.space/zh/index.html)
- **开源 3D 数据集（CC BY 4.0）**：[daftAI2026/lowpoly-world-assets](https://huggingface.co/datasets/daftAI2026/lowpoly-world-assets)
- **GitHub 仓库**：[daftAI2026/lowpoly-world](https://github.com/daftAI2026/lowpoly-world)

## 许可协议

MIT — 见 [LICENSE](./LICENSE)。
