# Sanitized Packaging & Privacy Hygiene

Rules for turning a verified Blender + glTF asset into a clean, reproducible, open-source-safe release package.

---

## 1. Canonical Public 3-Role Payload

Every published asset should ship only its clean, self-contained public roles:

| Role | Filename | Requirements |
| --- | --- | --- |
| Native source | `model.blend` (or `<id>-<slug>.blend`) | Opens cleanly with `--disable-autoexec`; zero scripts, zero drivers, zero external libraries; textures packed if used; compressed (Zstd/Gzip) or raw `.blend` header valid |
| Standard 3D exchange | `model.glb` (or `<id>-<slug>.glb`) | Valid `glTF` binary magic (`glTF`); Khronos `gltf-validator` (`maxIssues: 0`) 0 errors, 0 warnings, `truncated: false`; zero external URIs |
| Public cover image | `cover.png` (or `glb-hero.png` / `glb-front.png`) | Clean whole-model PNG (`>= 32x32`), EXIF/text chunks stripped, no watermarks, no text labels, no diagnostic overlays |

---

## 2. Strict Public Exclusion List

Before publishing or zipping any asset for public distribution, verify that **none** of the following leak into the archive, `.blend` packed datablocks, or public metadata JSON:

- **Third-party reference photos or input concepts** (never bundle `references/`, `inputs/`, or packed background reference images in `.blend`).
- **Diagnostic imagery** (wireframe overlays, diff heatmaps, normal maps meant only for QA, cropped failure screenshots, `not-asset` files).
- **Private paths & host leakage** (`/Users/...`, `/home/...`, `/content/...`, `/tmp/...`, Windows drive paths, local usernames inside Blender file paths or PNG metadata).
- **Cloud storage URLs, tokens, or internal review receipts** (private cloud-drive links, API keys, bearer tokens, internal tracking IDs, or private QA notes).
- **Internal draft / failure filenames leaking into titles** (never allow strings like `WIP`, `UNACCEPTED`, `Backup`, `Work Candidate`, or `R2-STATIC-<hash>` to enter public `name_en` / `name_zh` display fields).

---

## 3. Clean Image Normalization & Checksums

1. **Re-encode public cover PNG cleanly**: Decode the approved cover image and re-save as clean RGB/RGBA PNG without EXIF, ICC clutter, or text chunks (`tEXt`/`iTXt`/`zTXt`), preserving visual pixels cleanly.
2. **Verify archive & file integrity**:
   - Compute and store **SHA-256** checksums for every delivered file (`SHA256SUMS.txt` or release manifest JSON).
   - If packaging as a `.zip`, run `zipfile.ZipFile.testzip()` to confirm zero CRC errors and no unsafe path traversal entries (`../` or absolute paths).
3. **Bilingual metadata & licensing**:
   - Provide clean, human-readable object names (e.g., English + optional localized name) and an explicit category—never leave internal build tags as titles.
   - Include a clear open license (e.g., `CC BY 4.0` for 3D assets, `MIT` for tooling) with exact attribution text, and confirm all published assets are self-owned or explicitly licensed for redistribution.
