# lowpoly-world-blender

[中文说明](./README.zh.md)

An open-source AI Agent Skill for **building, auditing, and packaging crisp Lowpoly World-style 3D assets in Blender (`bpy`) and glTF 2.0 (`.glb`)**, distilled from creating and verifying 2,000+ open-source 3D models for [Lowpoly World](https://github.com/daftAI2026/lowpoly-world).

## Why This Skill Exists

Raw mesh-generation AI tools typically output unstructured triangle soup with messy topology, arbitrary scale, and broken UVs. Lowpoly World takes a different route: **AI agents author structured, silhouette-first low-poly geometry programmatically in Blender (`bpy`/`bmesh`)**, then run deterministic cross-format verification so every `.blend` and `.glb` pair is clean, lightweight, and immediately usable in Three.js, Unity, Godot, and Blender.

This skill packages that full **Build → Review → Audit → Package** workflow with progressive disclosure (`SKILL.md` under 120 lines + 6 focused on-demand references + 2 standalone QA scripts) for Claude Code, Codex, Antigravity, Amp, and Cursor.

## Directory Structure

```text
lowpoly-world-blender/
├── SKILL.md                             # Concise 6-stage build & QA workflow + router (<120 lines)
├── references/                          # Loaded on demand only when relevant
│   ├── lowpoly-modeling-style.md        # Silhouette-first design, part breakdown, bpy/bmesh patterns, PBR palettes, budgets
│   ├── geometry-topology.md             # Pre-build contracts, closed shells, end-caps, non-manifold, normals, retriangulation
│   ├── pbr-textures-uv.md               # Solid PBR vs packed textures, sRGB vs Non-Color, per-corner UVs
│   ├── gltf-export-animation.md         # Khronos maxIssues:0, static vs animated budgets, banning HOOK, sub-frame checks
│   ├── visual-qa-rendering.md           # Cold multi-view renders, light/dark alpha checks, 4-way diffs, honest scope claims
│   └── packaging-privacy.md             # 3-role delivery (.blend/.glb/cover.png), EXIF/reference stripping, SHA-256
├── scripts/                             # Deterministic CLI checks (zero prompt token overhead)
│   ├── validate_glb.cjs                 # Khronos gltf-validator wrapper (maxIssues: 0, external URIs blocked)
│   └── blender_parity_audit.py          # Headless Blender --disable-autoexec 5dp parity auditor
├── README.md
├── README.zh.md
└── LICENSE
```

## Quick Start

### 1. Install as an Agent Skill

```bash
npx skills add daftAI2026/lowpoly-world --skill lowpoly-world-blender
```

*(Or copy `skills/lowpoly-world-blender` into `~/.agents/skills/lowpoly-world-blender` or `.claude/skills/lowpoly-world-blender`.)*

### 2. Run the Bundled QA Scripts Directly

Validate a `.glb` with Khronos `gltf-validator` (`maxIssues: 0`, zero external URIs):

```bash
npm install --no-save gltf-validator
node scripts/validate_glb.cjs path/to/model.glb
```

Run cold-open 5-decimal-place BLEND ↔ GLB parity audit in headless Blender (5.0+ recommended):

```bash
blender --background --factory-startup --disable-autoexec \
  --python scripts/blender_parity_audit.py -- \
  --blend path/to/model.blend \
  --glb path/to/model.glb \
  --out audit.json
```

Optional flags:
- `--allow-packed-textures`: allow Principled BSDF materials with packed image textures (`packed: true` verified on both `.blend` and `.glb`).
- `--allow-animation`: allow explicitly scoped animated assets (still enforces zero scripts/drivers/libraries, zero non-glTF modifiers such as `HOOK`, Shape Key budget `<= 16`, and rest-pose 5dp parity).
- `--max-shape-keys <N>`: customize the Shape Key budget (default `16`).

## Live Showcase & Related Links

- **Interactive 3D Gallery (2,000+ Assets)**: [Lowpoly World Space](https://daftai2026-lowpoly-world.static.hf.space/en/index.html)
- **Open 3D Dataset (CC BY 4.0)**: [daftAI2026/lowpoly-world-assets](https://huggingface.co/datasets/daftAI2026/lowpoly-world-assets)
- **Repository**: [daftAI2026/lowpoly-world](https://github.com/daftAI2026/lowpoly-world)

## License

MIT — see [LICENSE](./LICENSE).
