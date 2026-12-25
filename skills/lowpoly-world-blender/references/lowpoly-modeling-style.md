# Lowpoly World Modeling Style & Procedural `bpy` Craft

How to design and construct recognizable, crisp, stylized low-poly 3D assets in Blender using Python (`bpy`)—producing clean editable meshes instead of unstructured triangle soup.

---

## 1. Visual Language & Silhouette-First Design

Low-poly modeling succeeds when an object is **instantly recognizable from its silhouette alone**, even before color or shading:

- **Primary silhouette first**: Block out overall real-world proportions in meters (height, width, depth, ground contact at `Z = 0`, forward facing `-Y` or consistent convention). Get the big massing right before adding secondary details.
- **Secondary structural cues**: Add the 3–6 unmistakable features that define the object's identity (e.g., armrest curve and tapered legs on a chair; pitched eaves, window mullions, and chimney on a house; stepped tiers and radial branch clusters on a pine tree).
- **Deliberate facet rhythm**: Avoid uniform high-poly subdivision. Use low segment counts (6–16 sides for cylinders/handles, 8–24 for large domes/wheels) where faceted low-poly charm reads clearly, and reserve extra edge loops only where silhouettes curve sharply.
- **Crisp shading hierarchy**: Separate sharp architectural/manufactured seams from gently smoothed organic curves using explicit edge sharpness / smooth shading rather than dumping high-poly bevels everywhere.

---

## 2. Logical Part Decomposition

Never build a complex object as one fused boolean blob. Decompose it into named, reusable components:

1. **Primary body / chassis**: Main structural shell or frame.
2. **Supports & ground contacts**: Legs, feet, wheels, base plinths—all resting cleanly at `Z = 0` without floating or sinking.
3. **Functional & joinery parts**: Hinges, brackets, knobs, rails, frames, trim, collars.
4. **Surface accents & movable elements**: Cushions, glass panes, lids, doors, blades, foliage clusters.

Benefits of logical decomposition:
- Every part gets a meaningful object name, clean local origin, and sensible parent-child hierarchy.
- Materials assign cleanly by semantic part without messy face-selection hacks.
- Local repairs touch only one component without breaking the rest of the assembly.

---

## 3. Procedural `bpy` Construction Patterns

Write deterministic, self-contained Blender Python scripts (`bpy` + `bmesh`) so any asset can be rebuilt, parameterized, or fixed cleanly:

- **Start from a clean scene**: Clear default objects (`bpy.ops.wm.read_factory_settings(use_empty=True)`), set metric units (`scene.unit_settings.system = 'METRIC'`), and keep all coordinates finite.
- **Prefer clean `bmesh` & constructive primitives over blind Booleans**:
  - Build extrusions, lathes (`spin`), lofted profiles, bridged loops, and swept tubes directly with `bmesh` so edge flow stays quad/clean-tri and watertight.
  - When Booleans are unavoidable (e.g., recessed windows or cutouts), inspect the resulting boundary immediately for n-gons, sliver triangles, and non-manifold vertices.
- **Maintain explicit clearances & overlaps**:
  - Seat attached parts (legs into aprons, branches into trunks, handles into collars) cleanly with intentional shallow embed (`1–5 mm` depending on scale) so zero-gap cracks never appear under perspective cameras.
  - Keep openings, passages, and gaps between separate parts genuinely open in 3D geometry.
- **Apply transforms deliberately**:
  - Apply `Scale` (`(1, 1, 1)`) on static mesh objects before normal checks and export.
  - Avoid negative scale determinants from mirroring (`scale.x = -1`); recalculate outward normals cleanly after any mirror operation.
- **Keep native `.blend` editable**: Save the genuine Blender authoring scene with logical objects and clean materials—never overwrite your native `.blend` by re-importing an exported `.glb`.

---

## 4. Color Palette & Material Discipline

Clean color harmony separates polished low-poly art from harsh programmer art:

- **3 to 7 cohesive materials per asset**: Choose a dominant base tone, 1–2 secondary structural tones (wood, matte metal, stone, fabric), and 1 restrained accent color.
- **Tuned Principled BSDF roughness**:
  - Matte wood / plaster / fabric / foliage: `Roughness 0.70–0.92`, `Metallic 0.0`
  - Painted plastic / ceramic / coated metal: `Roughness 0.35–0.55`, `Metallic 0.0–0.2`
  - Brushed or bare metal (brass, steel, aluminum): `Roughness 0.25–0.45`, `Metallic 0.80–1.0`
  - Glass / translucent panels: keep intentional thickness and explicit alpha/blend setup.
- **Prefer solid-color PBR first**: Most low-poly props, furniture, buildings, and vehicles look sharpest and load fastest with pure Principled BSDF materials (zero texture overhead, `< 200 KB` GLB). Use packed image textures only when printed labels, fabric weaves, or alpha foliage cards genuinely need them.

---

## 5. Practical Complexity Budgets

Treat these as healthy low-poly targets (not rigid cliffs—let silhouette clarity govern):

| Asset Family | Typical Triangle Budget | Target `.glb` Size |
| --- | --- | --- |
| Everyday props, tableware, tools, produce | 200 – 3,000 tris | 20 KB – 300 KB |
| Furniture, appliances, garments, vehicles | 1,000 – 15,000 tris | 100 KB – 2 MB |
| Detailed architecture, machinery, creatures | 3,000 – 35,000 tris | 300 KB – 5 MB |
| Complex foliage / dense canopy trees | 10,000 – 80,000 tris | 1 MB – 12 MB |
| Bounded animated assets (rig + sparse keys) | <= 25,000 tris, <= 16 Shape Keys | <= 3 MB |

---

## 6. Iterative Multi-View Self-Review Loop

Build in short visual feedback cycles instead of blind one-shot scripts:
1. Run the `bpy` build script headlessly to save `.blend` and export `.glb`.
2. Render a quick multi-view contact sheet (front, 3/4 hero, side, rear, top) from cold-opened geometry.
3. Critique **proportion, recognizability, ground contact, silhouette read, and color balance** first—fix structural flaws before polishing tiny details.
4. Once visually strong, advance to Khronos validation, Blender 5dp parity audit, and sanitized packaging.
