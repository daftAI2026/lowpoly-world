---
name: lowpoly-world-blender
description: Design, procedurally model, audit, and package crisp Lowpoly World-style 3D assets in Blender (bpy) and glTF 2.0 (.glb). Use this skill whenever a user wants to create stylized low-poly 3D models in Blender, write Blender Python (bpy/bmesh) modeling scripts, establish clean low-poly silhouettes, proportions, and PBR palettes, export zero-error GLB files, verify BLEND-to-GLB geometry/material/texture parity, debug mesh interpenetration, inverted normals, missing materials, unpacked textures, or bloated animated GLBs, or package clean open-source 3D assets without leaking reference images or metadata.
---

# Lowpoly World Blender Modeling & QA Workflow

An end-to-end workflow for **authoring stylized, clean low-poly 3D assets in Blender (`bpy`)** and **verifying them deterministically** as paired `.blend` + `.glb` files—distilled from building and shipping 2,000+ open-source assets for Lowpoly World.

Core principle: **build structured, silhouette-first geometry programmatically in Blender rather than generating messy triangle soup, and verify every exported `.glb` cold against its native `.blend` before calling an asset done.**

---

## End-to-End 6-Stage Workflow

Follow these stages in order. Never polish final renders or package an asset while geometry, glTF validation, or cross-format parity fails.

### Stage 1 — Pre-Build Intent & Silhouette Contract
Before writing modeling code, freeze the asset's design intent (and never rewrite intent backwards to excuse a broken build):
- **Identity & scope**: object name, real-world metric dimensions (meters/millimeters), ground contact at `Z = 0`, and asset class (`static` fixed pose, `rigid` assembly, or `animated` with explicit fps and frame range).
- **Logical part breakdown**: decompose the object into named structural components (main body, supports, joinery/trim, functional accents).
- **Interface rules**: explicitly list which part pairs touch or shallowly embed and which pairs must maintain clearance or open cavities; undeclared pairs must not interpenetrate.
- **Non-claims**: stylized digital artwork does not certify real-world engineering strength, safety, or manufacturing tolerances.

Read `references/lowpoly-modeling-style.md` for silhouette-first proportioning, procedural `bpy`/`bmesh` construction patterns, PBR palette tuning, and triangle budgets.

### Stage 2 — Procedural Blender Authoring (`bpy` / `bmesh`)
Build clean, editable native geometry that evaluates identically in Blender and glTF 2.0:
- Construct parts modularly with `bmesh` and clean primitives rather than destructive boolean blobs; preserve quad/clean-tri flow and logical parent-child hierarchies.
- Keep scenes clean and portable: apply object `Scale`, eliminate negative mirror determinants, assign a valid material to **every polygon** (`NO_MATERIAL` is forbidden), and keep **zero embedded scripts, zero drivers, and zero external linked libraries**.
- Use either **solid-color Principled BSDF PBR** (preferred for lightweight low-poly charm) or **packed image textures** (`packed: true` in both `.blend` and `.glb`, proper `sRGB` vs `Non-Color` spaces, active per-corner UVs). Avoid unbaked Blender-only procedural node trees.
- For animated assets, forbid non-glTF modifiers (`HOOK`, `CLOTH`, `SHRINKWRAP`, `LATTICE`, `SURFACE_DEFORM`). Use standard node transforms, `ARMATURE` skinning, linear keyframes, and sparse Shape Keys (`<= 16` total, target `.glb <= 3 MB`).

Read `references/geometry-topology.md`, `references/pbr-textures-uv.md`, or `references/gltf-export-animation.md` when resolving domain-specific mesh, material, UV, or animation challenges.

### Stage 3 — Iterative Visual Self-Review (Form & Silhouette)
After generating the first build, inspect cold-rendered multi-angle views (hero 3/4, front, side, rear, top):
- Check recognizability from silhouette alone, proportions, ground contact, color harmony, and obvious clipping or missing parts.
- Fix structural or aesthetic flaws cleanly in the native `bpy` build script and re-export—never patch defects in post-processing or by re-importing `.glb` over the native `.blend`.

### Stage 4 — Khronos glTF 2.0 Zero-Issue Validation
Validate every exported `.glb` using Khronos `gltf-validator` with **`maxIssues: 0`** (disabling the default `1000` cap so benign `INFO`/`HINT` counts on dense foliage never truncate reports or hide real errors):
- Required pass criteria: `numErrors === 0`, `numWarnings === 0`, `truncated === false`, zero external URI fetches.

```bash
node scripts/validate_glb.cjs /path/to/model.glb
```

### Stage 5 — Cold-Open Native ↔ GLB Parity & Independent Visual QA
Cold-open both files in a fresh headless Blender process (`--background --factory-startup --disable-autoexec`) so cached authoring state cannot hide defects:

```bash
blender --background --factory-startup --disable-autoexec \
  --python scripts/blender_parity_audit.py -- \
  --blend /path/to/model.blend \
  --glb /path/to/model.glb \
  --out /path/to/audit.json
```

Pass `--allow-packed-textures` for textured PBR models and `--allow-animation` only for explicitly scoped animated models. After numeric parity passes, render fixed multi-view cold comparisons from both `.blend` and `.glb` (checking transparent alpha edges against both light and dark backdrops). Never migrate old approvals onto modified file hashes.

Read `references/visual-qa-rendering.md` for cold lighting controls, 4-way regression diffs, and honest scope statements.

### Stage 6 — Sanitized Public Delivery Packaging
Package only the **3 clean public roles**: `model.blend`, `model.glb`, and a clean whole-model `cover.png` (EXIF/text chunks stripped, no watermarks or diagnostic overlays).
- Exclude all third-party reference images, diagnostic heatmaps/crops, private host paths, cloud links, and internal draft tags (`WIP`, `UNACCEPTED`, `Backup`) from archives and display titles.
- Record SHA-256 checksums, verify ZIP CRC integrity, and attach clear licensing (e.g., `CC BY 4.0` for original 3D art).

Read `references/packaging-privacy.md` for the full sanitization checklist.

---

## Reference & Script Routing

Load references only when needed for the task at hand:

| Resource | When to load or execute |
| --- | --- |
| `references/lowpoly-modeling-style.md` | Starting a new model: silhouette design, part breakdown, `bpy`/`bmesh` patterns, PBR palettes, triangle budgets |
| `references/geometry-topology.md` | Multi-part interfaces, closed shells, hidden end-caps, non-manifold/coplanar fixes, normals, mirror handedness |
| `references/pbr-textures-uv.md` | Material slots, Principled BSDF parity, packed textures, `sRGB` vs `Non-Color`, per-corner UVs |
| `references/gltf-export-animation.md` | Khronos `gltf-validator`, static vs animated scope, removing `HOOK` modifiers, Shape Key/size budgets, sub-frame checks |
| `references/visual-qa-rendering.md` | Cold-open multi-view rendering, alpha/backdrop edge checks, 4-way diffs, honest scope boundaries |
| `references/packaging-privacy.md` | Clean 3-role releases, stripping EXIF/references/private paths, SHA-256 checksums, metadata hygiene |
| `scripts/validate_glb.cjs` | Run via Node.js to validate `.glb` with `maxIssues: 0` and blocked external URIs |
| `scripts/blender_parity_audit.py` | Run via `blender --background --factory-startup --disable-autoexec` for deterministic 5dp parity checks |
