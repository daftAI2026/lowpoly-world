#!/usr/bin/env python3
"""
Deterministic Blender <-> GLB cross-format parity auditor.

Must be invoked via headless Blender with autoexec disabled:
  blender --background --factory-startup --disable-autoexec \
    --python scripts/blender_parity_audit.py -- \
    --blend /path/to/model.blend \
    --glb /path/to/model.glb \
    [--out /path/to/report.json] \
    [--allow-packed-textures] \
    [--allow-animation] \
    [--max-shape-keys 16]

Zero external Python dependencies (uses Blender bpy + Python stdlib only).
Exit code 0 = all enabled gates passed; exit code 2 = QA failure(s) found.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import signal
import sys

import bpy

NON_GLTF_MODIFIERS = frozenset(
    {"HOOK", "CLOTH", "SHRINKWRAP", "LATTICE", "SURFACE_DEFORM", "SIMPLE_DEFORM"}
)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def check_blend_header(path: Path) -> bool:
    """Accept raw BLENDER, Zstd-compressed (.blend), or Gzip-compressed .blend."""
    with path.open("rb") as fh:
        head = fh.read(7)
    return head == b"BLENDER" or head[:4] == b"\x28\xb5\x2f\xfd" or head[:2] == b"\x1f\x8b"


def check_glb_header(path: Path) -> bool:
    with path.open("rb") as fh:
        return fh.read(4) == b"glTF"


def canonical_float(value: float) -> float:
    return 0.0 if value == 0.0 else value


def sig_hash(items) -> str:
    return hashlib.sha256(json.dumps(items, separators=(",", ":")).encode("utf-8")).hexdigest()


def snapshot_scene() -> tuple[dict, dict]:
    """Single-pass evaluated geometry, material, texture, and safety snapshot."""
    geo_tris = []
    geo_tris_num = []
    mat_tris = []
    mat_tris_num = []
    material_names = set()
    used_mat_props = set()
    linked_materials = set()
    non_gltf_mods = []
    total_shape_keys = 0
    max_shape_keys_per_mesh = 0
    invalid_coordinates = 0
    min_x = min_y = min_z = math.inf
    max_x = max_y = max_z = -math.inf
    has_points = False

    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]

    for obj in mesh_objects:
        for mod in obj.modifiers:
            if mod.type in NON_GLTF_MODIFIERS:
                non_gltf_mods.append({"object": obj.name, "modifier": mod.name, "type": mod.type})

        if obj.data.shape_keys and obj.data.shape_keys.key_blocks:
            sk_count = len(obj.data.shape_keys.key_blocks)
            total_shape_keys += sk_count
            if sk_count > max_shape_keys_per_mesh:
                max_shape_keys_per_mesh = sk_count

        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        try:
            mesh.calc_loop_triangles()
            slots = obj.material_slots
            slot_count = len(slots)
            slot_props = []
            slot_props_num = []

            for slot in slots:
                mat = slot.material
                if mat:
                    material_names.add(mat.name)
                bsdf = (
                    next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                    if mat and mat.use_nodes and mat.node_tree
                    else None
                )
                if bsdf:
                    inputs = [bsdf.inputs[k] for k in ("Base Color", "Metallic", "Roughness")]
                    if any(inp.is_linked for inp in inputs):
                        linked_materials.add(mat.name)
                    vals = tuple(round(float(v), 5) for v in inputs[0].default_value) + (
                        round(float(inputs[1].default_value), 5),
                        round(float(inputs[2].default_value), 5),
                    )
                    vals_num = tuple(canonical_float(v) for v in vals)
                elif mat:
                    vals = tuple(round(float(v), 5) for v in mat.diffuse_color) + (
                        round(float(mat.metallic), 5),
                        round(float(mat.roughness), 5),
                    )
                    vals_num = tuple(canonical_float(v) for v in vals)
                else:
                    vals = ("NO_MATERIAL",)
                    vals_num = vals
                slot_props.append(vals)
                slot_props_num.append(vals_num)

            matrix_eval = evaluated.matrix_world
            verts = mesh.vertices
            n_verts = len(verts)
            pts = [None] * n_verts
            pts_num = [None] * n_verts

            for idx in range(n_verts):
                world = matrix_eval @ verts[idx].co
                px, py, pz = float(world[0]), float(world[1]), float(world[2])
                if not (math.isfinite(px) and math.isfinite(py) and math.isfinite(pz)):
                    invalid_coordinates += 1
                rx, ry, rz = round(px, 5), round(py, 5), round(pz, 5)
                pts[idx] = (rx, ry, rz)
                pts_num[idx] = (canonical_float(rx), canonical_float(ry), canonical_float(rz))

            for tri in mesh.loop_triangles:
                v0, v1, v2 = tri.vertices[0], tri.vertices[1], tri.vertices[2]
                p0, p1, p2 = pts[v0], pts[v1], pts[v2]
                has_points = True
                for pt in (p0, p1, p2):
                    if pt[0] < min_x: min_x = pt[0]
                    if pt[0] > max_x: max_x = pt[0]
                    if pt[1] < min_y: min_y = pt[1]
                    if pt[1] > max_y: max_y = pt[1]
                    if pt[2] < min_z: min_z = pt[2]
                    if pt[2] > max_z: max_z = pt[2]

                gt = tuple(sorted((p0, p1, p2)))
                gtn = tuple(sorted((pts_num[v0], pts_num[v1], pts_num[v2])))
                geo_tris.append(gt)
                geo_tris_num.append(gtn)

                mi = tri.material_index
                vals = slot_props[mi] if mi < slot_count else ("NO_MATERIAL",)
                vals_num = slot_props_num[mi] if mi < slot_count else ("NO_MATERIAL",)
                used_mat_props.add(vals)
                mat_tris.append((gt, vals))
                mat_tris_num.append((gtn, vals_num))
        finally:
            evaluated.to_mesh_clear()

    geo_tris.sort()
    geo_tris_num.sort()
    mat_tris.sort(key=str)
    mat_tris_num.sort(key=str)

    bounds = [[min_x, max_x], [min_y, max_y], [min_z, max_z]] if has_points else []
    dims = [round(hi - lo, 5) for lo, hi in bounds] if bounds else []
    images = [
        {"name": img.name, "packed": bool(img.packed_file), "source": img.source, "size": list(img.size)}
        for img in bpy.data.images
        if img.source not in {"GENERATED", "VIEWER"}
    ]
    driver_count = sum(
        len(getattr(id_block, "animation_data", None).drivers)
        for col in (bpy.data.objects, bpy.data.meshes, bpy.data.shape_keys, bpy.data.materials)
        for id_block in col
        if getattr(id_block, "animation_data", None)
    )

    geo = {
        "mesh_objects": len(mesh_objects),
        "triangles": len(geo_tris),
        "materials": len(material_names),
        "world_bounds_m": bounds,
        "dimensions_m": dims,
        "nonfinite_coordinates": invalid_coordinates,
        "triangle_signature_5dp": sig_hash(geo_tris),
        "triangle_numeric_signature_5dp": sig_hash(geo_tris_num),
        "images": images,
        "embedded_text_names": [t.name for t in bpy.data.texts],
        "linked_libraries": [lib.filepath for lib in bpy.data.libraries],
        "driver_count": driver_count,
        "animation_action_count": len(bpy.data.actions),
        "armature_objects": sum(1 for o in bpy.context.scene.objects if o.type == "ARMATURE"),
        "non_gltf_modifiers": non_gltf_mods,
        "total_shape_keys": total_shape_keys,
        "max_shape_keys_per_mesh": max_shape_keys_per_mesh,
        "autoexec_failed": bool(bpy.app.autoexec_fail),
    }
    mat = {
        "triangle_count": len(mat_tris),
        "has_unassigned_material": ("NO_MATERIAL",) in used_mat_props,
        "linked_materials": sorted(linked_materials),
        "triangle_material_signature_5dp": sig_hash(mat_tris),
        "triangle_material_numeric_signature_5dp": sig_hash(mat_tris_num),
    }
    return geo, mat


def evaluate_gates(
    src_geo: dict,
    src_mat: dict,
    glb_geo: dict,
    glb_mat: dict,
    *,
    source_unchanged: bool,
    autoexec_disabled: bool,
    allow_packed_textures: bool,
    allow_animation: bool,
    max_shape_keys: int,
) -> list[str]:
    failures = []
    if not source_unchanged or not autoexec_disabled:
        failures.append("native_read_safety")
    if src_geo["triangle_numeric_signature_5dp"] != glb_geo["triangle_numeric_signature_5dp"]:
        failures.append("native_glb_geometry_5dp_mismatch")

    for side, geo, mat in (("source", src_geo, src_mat), ("glb_import", glb_geo, glb_mat)):
        if geo["triangles"] <= 0 or geo["nonfinite_coordinates"] > 0:
            failures.append(f"{side}_invalid_geometry")
        if geo["embedded_text_names"] or geo["linked_libraries"] or geo["driver_count"] or geo["autoexec_failed"]:
            failures.append(f"{side}_unsafe_execution_or_external_link")
        if mat["has_unassigned_material"]:
            failures.append(f"{side}_unassigned_material")
        if geo["non_gltf_modifiers"]:
            failures.append(f"{side}_non_gltf_modifiers")
        if not allow_animation and (geo["animation_action_count"] > 0 or geo["armature_objects"] > 0):
            failures.append(f"{side}_unexpected_animation_or_rig")
        if geo["total_shape_keys"] > max_shape_keys:
            failures.append(f"{side}_excessive_shape_keys")

    bounds = glb_geo["world_bounds_m"]
    if (
        len(bounds) != 3
        or any(len(ax) != 2 or not all(math.isfinite(v) for v in ax) or ax[1] < ax[0] for ax in bounds)
    ):
        failures.append("invalid_dimensions")

    has_textures = bool(
        src_geo["images"] or glb_geo["images"] or src_mat["linked_materials"] or glb_mat["linked_materials"]
    )
    if has_textures:
        if not allow_packed_textures:
            failures.append("textures_require_allow_packed_textures_flag")
        else:
            for side, geo, mat in (("source", src_geo, src_mat), ("glb_import", glb_geo, glb_mat)):
                if any(not img["packed"] for img in geo["images"]):
                    failures.append(f"{side}_unpacked_external_image")
                if not geo["images"] and not mat["linked_materials"]:
                    failures.append(f"{side}_missing_packed_texture_or_link")
    else:
        if src_mat["triangle_material_numeric_signature_5dp"] != glb_mat["triangle_material_numeric_signature_5dp"]:
            failures.append("triangle_material_properties_5dp_mismatch")

    return sorted(set(failures))


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Blender <-> GLB deterministic 5dp parity auditor")
    parser.add_argument("--blend", required=True, help="Path to native .blend file")
    parser.add_argument("--glb", required=True, help="Path to exported .glb file")
    parser.add_argument("--out", default="", help="Optional JSON output report path")
    parser.add_argument("--allow-packed-textures", action="store_true", help="Allow packed-texture PBR assets")
    parser.add_argument("--allow-animation", action="store_true", help="Allow explicitly scoped animated assets")
    parser.add_argument("--max-shape-keys", type=int, default=16, help="Maximum allowed total Shape Keys per scene")
    parser.add_argument("--timeout", type=int, default=240, help="Per-audit timeout in seconds")
    return parser.parse_args(argv)


def main() -> int:
    args = parse_args()
    blend_path = Path(args.blend).resolve()
    glb_path = Path(args.glb).resolve()
    if not blend_path.is_file() or not check_blend_header(blend_path):
        print(json.dumps({"passed": False, "failures": ["invalid_blend_file"]}))
        return 2
    if not glb_path.is_file() or not check_glb_header(glb_path):
        print(json.dumps({"passed": False, "failures": ["invalid_glb_file"]}))
        return 2

    before = {"blend": sha256_file(blend_path), "glb": sha256_file(glb_path)}

    def _timeout(_signum, _frame):
        raise TimeoutError(f"Blender parity audit exceeded {args.timeout}s")

    if hasattr(signal, "SIGALRM"):
        signal.signal(signal.SIGALRM, _timeout)
        signal.alarm(args.timeout)
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.wm.open_mainfile(filepath=str(blend_path), load_ui=False, use_scripts=False)
        src_geo, src_mat = snapshot_scene()

        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(glb_path))
        glb_geo, glb_mat = snapshot_scene()

        bpy.ops.wm.read_factory_settings(use_empty=True)
    finally:
        if hasattr(signal, "SIGALRM"):
            signal.alarm(0)

    after = {"blend": sha256_file(blend_path), "glb": sha256_file(glb_path)}
    autoexec_disabled = not bpy.context.preferences.filepaths.use_scripts_auto_execute
    failures = evaluate_gates(
        src_geo,
        src_mat,
        glb_geo,
        glb_mat,
        source_unchanged=(before == after),
        autoexec_disabled=autoexec_disabled,
        allow_packed_textures=args.allow_packed_textures,
        allow_animation=args.allow_animation,
        max_shape_keys=args.max_shape_keys,
    )

    report = {
        "passed": len(failures) == 0,
        "failures": failures,
        "blender_version": bpy.app.version_string,
        "autoexec_disabled": autoexec_disabled,
        "source_files_unchanged": before == after,
        "sha256": after,
        "same_world_triangles_5dp": src_geo["triangle_numeric_signature_5dp"] == glb_geo["triangle_numeric_signature_5dp"],
        "same_material_properties_5dp": src_mat["triangle_material_numeric_signature_5dp"] == glb_mat["triangle_material_numeric_signature_5dp"],
        "triangles": glb_geo["triangles"],
        "dimensions_m": glb_geo["dimensions_m"],
        "source": src_geo,
        "glb_import": glb_geo,
        "materials": {"source": src_mat, "glb_import": glb_mat},
    }

    if args.out:
        out_p = Path(args.out).resolve()
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    summary = {k: report[k] for k in ("passed", "failures", "blender_version", "triangles", "dimensions_m", "same_world_triangles_5dp", "same_material_properties_5dp")}
    print(json.dumps(summary, ensure_ascii=False))
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
