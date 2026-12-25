# glTF 2.0 Export & Animation Boundaries

Rules for zero-issue Khronos validation, clean static exports, and lightweight, mathematically consistent animations.

---

## 1. Khronos glTF-Validator Gate (`maxIssues: 0`)

Every `.glb` must pass Khronos `gltf-validator` with:
- **`numErrors === 0`**
- **`numWarnings === 0`**
- **`truncated === false`**
- **Zero external URI dependencies** (all buffers and images embedded in the `.glb` binary).

### Why `maxIssues: 0` Matters
By default, `gltf-validator` caps reported messages at `1000` (`maxIssues: 1000`). On complex multi-part low-poly assets (such as trees with hundreds of merged leaf branches), Blender's exporter can emit >1,000 benign `INFO` or `HINT` notices (e.g., `UNUSED_OBJECT`), setting `truncated: true` even when `numErrors === 0` and `numWarnings === 0`. Passing `maxIssues: 0` disables truncation so every real error or warning is guaranteed to be seen without false rejections.

---

## 2. Static Assets vs Animated Assets

Keep the scope boundary crisp—never smuggle an accidental action or unused rig into a static asset:

### Static Assets (Default)
- `bpy.data.actions` count = **0** in both `.blend` and imported `.glb`.
- `ARMATURE` objects = **0**.
- `drivers` = **0**, embedded `bpy.data.texts` scripts = **0**, external `bpy.data.libraries` = **0**.
- If an asset has multiple static poses (e.g., `CLOSED` and `OPEN`, or `LOWER` and `RAISED`), treat them as separate verified static pose files—never claim multiple static poses are a continuous animation.

### Animated Assets (Explicitly Scoped Only)
When an asset intentionally includes a short digital animation (e.g., a 3–6 second door swing, rotating vent, or folding mechanism):
1. **Zero non-glTF modifiers**: Forbid Blender-only modifiers such as **`HOOK`**, `CLOTH`, `SHRINKWRAP`, `LATTICE`, `SURFACE_DEFORM`, and `SIMPLE_DEFORM`. Because glTF 2.0 has no `HOOK` modifier, exporters must approximate or bake them into skins/morphs, causing both cross-format floating-point drift (even sub-micron boundary straddling at 5dp) and massive file bloat.
2. **Use glTF-native evaluation paths only**:
   - Rigid parts: standard **Node Transform** hierarchy or **Armature** rigid bone weights (`1.0`).
   - Soft/deforming parts (fabric, straps, elastic bands): bind attachment points to standard **Armature bones** + at most a few sparse **key-state Shape Keys** (e.g., `Basis`, `HalfFold`, `Closed`).
3. **Hard Shape Key & GLB size budgets**:
   - Keep total scene Shape Keys **<= 16** (ideally **<= 8 per mesh**, with at most **<= 4 active non-zero** at any frame) to stay within real-world WebGL / Three.js / `<model-viewer>` GPU morph-target limits.
   - Never bake frame-by-frame Shape Keys (hundreds of morph targets can turn a 10k-triangle low-poly stool into an 80+ MB `.glb`).
   - Target animated `.glb` size **<= 3 MB** (ideally `< 1.5 MB`) for instant web preview.
4. **Linear keyframe alignment**:
   - Declare exact `fps` and frame range (e.g., `30 fps`, frames `1..121` = `4.0 s`).
   - Use **`LINEAR` interpolation** on baked/keyed channels so Blender and glTF evaluate the exact same piecewise-linear path without Bezier-to-CubicSpline resampling drift.
   - **Zero-weight joint indices & skin roots**: Ensure every skinning joint index is valid even when its weight is `0.0`, normalize non-zero weights, and avoid removing non-identity parent nodes above a skinned mesh without verifying inverse bind matrices.
   - **Preserve editable author source**: Never overwrite the native authoring `.blend` by re-importing the exported `.glb` just to force parity. Keep native `.blend` cleanly editable and fix export/transform structure directly.
5. **Multi-phase & sub-frame verification**:
   - Do not verify only frame 0 or integer keyframes. Check both the rest pose (frame 1 / `t = 0`), keyframe phases (0%, 25%, 50%, 75%, 100%), and **off-keyframe midpoints**—swept rigid collisions, quaternion interpolation drift, and thin-layer clipping frequently appear *between* keyframes.
   - Distinguish **same-phase** vs **same-timestamp (seconds)** alignment when comparing Blender frame numbers against glTF floating-point time accessors, and label animated assets transparently in metadata/quality scope.
