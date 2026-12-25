# PBR Materials, Textures & UV Parity

Guidelines for keeping Principled BSDF materials, packed textures, and UVs consistent between native `.blend` files and exported `.glb` binaries.

---

## 1. Zero Unassigned Faces

Every triangle in every mesh object must reference a valid material slot:
- Check `face.material_index < len(obj.material_slots)` and `obj.material_slots[i].material is not None`.
- Any `NO_MATERIAL` face fails QA immediately because different engines fall back to unpredictable default shaders (white, magenta, or black).

---

## 2. Two Supported PBR Profiles

Choose one explicit profile per asset (or per material) and verify it cleanly:

### Profile A — Solid-Color Principled BSDF (No Textures)
Best for crisp, lightweight low-poly assets:
- Use a single `Principled BSDF` node connected directly to `Material Output -> Surface`.
- Keep `Base Color` (RGBA), `Metallic`, and `Roughness` as direct scalar/color defaults (unlinked sockets).
- Verify **per-triangle 5-decimal-place parity** of `(R, G, B, A, Metallic, Roughness)` between native `.blend` and cold-imported `.glb`.
- Watch `Base Color` alpha: in glTF, alpha `< 1.0` requires appropriate blend/mask mode; unintentional `alpha != 1.0` on opaque surfaces causes mismatched transparency parity.

### Profile B — Packed-Texture Principled BSDF
Use when surface graphics, foliage alpha cards, labels, or fabric weaves require image textures:
- Connect standard glTF-supported image texture nodes (`Base Color`, `Metallic-Roughness`, `Normal Map`, `Alpha` / `Emission` where supported by glTF 2.0 core).
- **All images MUST be packed** inside both the `.blend` (`image.packed_file is not None`) and the `.glb` (embedded binary bufferView, zero external URI references).
- Avoid external relative/absolute file paths (`//textures/...`, `/Users/...`). External paths break silently on another machine and fail portability gates.
- Prefer power-of-two image dimensions (e.g., `512x512`, `1024x1024`) when authoring new textures to minimize GPU memory and file size.

---

## 3. Avoid Non-Portable Blender Shader Graphs

glTF 2.0 cannot export arbitrary Blender procedural node trees (`Noise Texture`, `Voronoi`, `ColorRamp`, `MixRGB` chains, `Ambient Occlusion`, `Geometry`, `Shader Mix` math).

If your native `.blend` relies on procedural nodes:
- **Either** simplify to clean Principled BSDF scalar values (Profile A),
- **Or** bake the procedural output into packed image textures and wire a clean glTF-native Principled BSDF graph (Profile B) before exporting.

Leaving an unbaked procedural graph in `.blend` while shipping a flat fallback in `.glb` guarantees a visual mismatch between source and export.

---

## 4. UV & Transparency Pitfalls

- **UV map consistency (per face corner)**: UVs belong to oriented face corners (loops), not bare vertex positions—vertices along UV seams share one 3D position but hold distinct UV coordinates. Always compare active UV layers per oriented triangle corner across `.blend` and `.glb`.
- **Color space & channel mapping**: Use `sRGB` for color maps (Base Color, Emission) and `Non-Color` / linear for data maps (Roughness, Metallic, Ambient Occlusion, Normal). Applying sRGB gamma to data maps silently corrupts reflections and shading.
- **Vertex color precision**: If using vertex color attributes, verify storage bit-depth and consumer decoding separately; 8-bit quantization can introduce visible banding even when material parameters match.
- **Semi-transparent surfaces**: Test transparent/alpha-cutout materials against **both light and dark backgrounds**. Alpha premultiplication, double-sided faces, and blend-mode sorting errors often stay invisible against a single mid-gray studio backdrop.
- **No hidden unused images**: Purge orphan/unused image datablocks before saving so reference photos or temporary bake targets never remain packed inside the `.blend` file.
