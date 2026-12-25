# Geometry & Topology Rules

Deterministic geometric standards for low-poly Blender assets intended for clean `.blend` + `.glb` distribution.

---

## 1. Pre-Build Intent Contract

Before modeling or repairing a multi-part object, define three things explicitly so QA evaluates against design intent rather than guesswork:

1. **Part list & stable names**: Assign every meaningful component a clear, stable object name.
2. **Pairwise interface rules**:
   - **Joined / contact pairs**: Parts intended to touch or embed (e.g., a pole seated inside a socket). Distinguish *flush shared-boundary contact* from *intentional shallow embed*.
   - **Clearance pairs**: Parts that must stay separated (e.g., moving clearances, hollow channels, gaps between tines/claws/slats).
   - **Default rule**: Any pair not explicitly allowed to touch is forbidden to interpenetrate.
3. **Intended voids & cavities**: Declare openings, holes, and internal air gaps explicitly. Never rely on silhouette screenshots alone to assume a hole or cavity is still open after remeshing.

---

## 2. Closed Shells, End-Caps, and Root Junctions

A common failure in stylized low-poly assemblies (branches, legs, handles, limbs, brackets) is an end-cap or root face poking slightly outside its host mesh:

- **Embed vs outer transition**: An internal cap closing a branch or limb root should remain strictly inside the host volume (positive inward margin, zero exposed vertices, zero unintended breakthrough on the far wall of the host). The visible collar where the part exits the host must meet cleanly without gaps.
- **Thin appendages and bristles**: Fine parts (leaves, needles, railings, antennae, legs) can protrude through thin host shells even when the overall silhouette looks fine. Inspect every root group against its host shell directly rather than checking only the outer bounding box.
- **No self-intersection on single-shell meshes**: Even a single-object closed mesh must be checked for non-adjacent face self-intersections, degenerate zero-area triangles, point/edge non-manifold artifacts, floating vertices/edges, and non-finite (`NaN`/`Inf`) vertex coordinates.
- **Duplicate coplanar skins**: Remove unintentional overlapping coplanar faces with identical or differing materials. Remember that z-fighting can occur in *both* `.blend` and `.glb` simultaneously—a zero render diff between formats does not rule out a shared geometry defect.
- **Handedness & mirror transforms**: Define left/right parts in the object's local coordinate system (not camera screen space). Check for negative determinant transforms after mirroring, which flip face winding, normals, UVs, or hinge rotation direction.
- **Satisfiability pre-check**: Confirm that geometric rules are mutually compatible before iterating (for instance, demanding solid junction contact while simultaneously forbidding every boundary touch is mathematically unsatisfiable; document the exact legal contact definition instead).

---

## 3. Coplanar Retriangulation & Normal Preservation

When fixing triangulation errors, thin slivers, or n-gons on flat or gently curved surfaces:

- **Preserve untouched faces**: Do not remesh or flatten the entire object to fix a local defect. Isolate the minimum affected face set and preserve vertex coordinates and normals on untouched regions.
- **N-gons vs cold-imported corners**: A flat n-gon's geometric face normal in Blender does not automatically equal the split loop/corner normals produced after triangulation and glTF export. Always inspect post-triangulation corner normals on both the native `.blend` and the cold-imported `.glb`.
- **Beware non-uniform node scale**: Leaving non-uniform object scale (`scale != (1, 1, 1)`) can make world-space vertex positions look right while distorting exported normals or causing subtle discrepancies after glTF import. Apply scale cleanly before final normal checks.
- **Shared-normal splits**: On folded or creased edges, modifying one face sharing a vertex can alter shading across the adjacent face unless hard edges / split normals are explicitly preserved.

---

## 4. Coordinate Precision & Signed-Zero Hygiene

- **5-decimal-place world-space parity**: Native `.blend` and cold-imported `.glb` evaluated world-space triangles should match when rounded to 5 decimal places (`0.00001 m` = `10 µm`).
- **Signed-zero normalization**: Floating-point export often converts `0.0` into `-0.0` (or vice versa) across formats. Normalize `-0.0` to `0.0` when comparing numeric parity, while still tracking exact formatting stability.
- **Avoid metric drift from extreme scales**: Model in real-world meters whenever possible. Check that every axis has a finite positive extent (`max > min`, no collapsed 2D plane masquerading as a 3D asset unless intentionally flat and declared).
- **Do not fix one defect by creating another**: Whenever a local repair moves vertices or adds edge loops, re-verify neighboring parts, existing legal junctions, and total triangle budget across the entire asset—never sign off on a local metric improvement alone.
