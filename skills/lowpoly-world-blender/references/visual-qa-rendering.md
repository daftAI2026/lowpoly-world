# Independent Visual QA & Cold Rendering

Visual verification complements—never replaces—binary and geometric QA. Run visual QA only **after** Khronos validation and Blender 5dp parity pass.

---

## 1. Cold-Open Dual-Source Rendering

Never sign off using screenshots captured inside the live modeling session:
- Open the saved `.blend` in a fresh headless Blender process (`--background --factory-startup --disable-autoexec`) and render the target views.
- Open a fresh empty Blender scene, import the exported `.glb`, and render the **exact same camera matrices, focal length, lighting rig, render engine, sample count, and RNG seed**.
- Compare the paired renders side by side (and programmatically via pixel/channel diffs if automated). When revising an existing asset, compare **four ways**—old native vs new native, old export vs new export, and new native vs new export—because matching new native and new export alone can hide a shared regression.
- **Never patch defects in post-processing**: Fix geometry, UV, normal, and material issues in the actual 3D source; never paint over render artifacts or substitute unverified previews.

---

## 2. Standard Coverage & Backdrop Checks

- **Whole-model coverage**: Capture a clean hero/front view plus multi-angle coverage (typically an 8-view turntable around the object + top/oblique angles) showing the complete silhouette without cropping.
- **Alpha & backdrop sensitivity**: Render with transparent background (`film_transparent = True`) and composite over **both light and dark backdrops**. Edge halos, thin alpha-cutout fringes, and semi-transparent sorting artifacts often hide on neutral gray.
- **Separate RGB from Alpha**: When diagnosing visual differences, inspect opaque RGB channels, the Alpha channel, and composited semi-transparent edges separately so background blending does not mask geometry or shader errors.

---

## 3. Diagnostic Probes vs Production Renders

Keep three camera categories strictly separate and never substitute one for another:
1. **Public cover / hero render**: Clean, ordinary whole-model presentation image for catalog cards and users.
2. **Independent QA turntable views**: Reproducible fixed-camera multi-view renders used to verify silhouette, proportions, and native-vs-GLB visual parity.
3. **Diagnostic close-ups / probes**: Wireframes, normal-pass EXRs, lighting probes, or cropped zoom-ins used to debug a specific seam or shading defect. Keep diagnostic outputs private—never ship them as public previews.

### Positive Controls
When debugging a subtle visual difference between native and GLB, verify your test rig works by running a small positive control (e.g., confirm that moving a light or toggling a part actually changes the rendered diff). Treat stochastic single-pixel Monte Carlo noise separately from deterministic geometry/normal/material differences by re-rendering at higher samples with two different seeds: real geometry or shading bugs persist across seeds; pure path-tracing noise vanishes.

---

## 4. Honest Scope & Non-Migration of Sign-Offs

- **No sign-off migration**: Approvals bind strictly to exact file SHA-256 digests. Any edit to `.blend` or `.glb` invalidates prior renders and approvals.
- **No local-metric substitution**: Fixing one seam or lowering one numeric error does not prove the whole asset passed; always re-verify the complete asset after every edit.
- **Explicit boundaries**: Document what was verified (e.g., static finite artwork, 8-view cold render parity, or specific animated phase coverage) and never over-claim unverified properties (such as physical structural strength, real-world manufacturing accuracy, or arbitrary third-party game engine parity).
