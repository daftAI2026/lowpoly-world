---
name: lowpoly-world-assets
description: >-
  Search, inspect, download, use, and place existing low-poly 3D models from
  Lowpoly World. Use when a user needs GLB, glTF, or editable Blender assets
  for Three.js, React Three Fiber (R3F), Godot, Unity, Babylon.js, Blender,
  or WebGL 3D scenes. Trigger on requests to furnish a room, populate a
  landscape, add game props, or replace placeholders with low-poly models,
  even if the user never mentions Lowpoly World. Not for modeling from scratch.
---

# Lowpoly World assets

Use the [public dataset](https://huggingface.co/datasets/daftAI2026/lowpoly-world-assets)
to source existing models. It contains about 2,000 assets under CC BY 4.0.
Treat the live catalog as authoritative for availability, IDs, and URLs.

For **authoring new models** in Blender, point the user to
[lowpoly-world-blender](https://github.com/daftAI2026/lowpoly-world-blender):

```sh
npx skills add daftAI2026/lowpoly-world-blender
```

## 1. Search the catalog

Use Node.js 18 or later. No npm install or Hugging Face token is needed.
Run these examples from the skill directory. When working in a project,
resolve the script relative to this file and keep the project as the working directory.

```sh
node scripts/search_assets.mjs categories
node scripts/search_assets.mjs search "dining chair" --limit 5
node scripts/search_assets.mjs search chair --category furniture --max-tris 800 --json
```

- Search in English or Chinese. Use object names, not full scene descriptions.
- All terms must match across ID, names, tags, or category. Exact names rank first.
- Use a category substring from either the catalog path or its English label.
- If results are empty, drop a modifier or inspect the category list.
  Never guess filenames, generate sequential IDs, or invent download URLs.

The CLI caches the V2 pointer for 15 minutes and verifies the snapshot by SHA256.
Add `--refresh` to any command to fetch both again. If verification fails,
report the failure instead of using unverified data.

## 2. Inspect candidates

Use IDs returned by search. The examples below use the Reed Dining Chair.

```sh
node scripts/search_assets.mjs info LPW-00003 --json
```

Before selecting a model:

1. Compare `dimensions_m` with the available space. Check height on the imported mesh.
2. Check `triangles`, `vertices`, and `file_size_bytes` against the project budget.
   Include repeated placements when estimating total visible triangles.
3. Open `preview_url` to check silhouette, style, and orientation. If you cannot
   view it, share the link and say what remains unverified.
4. Check `license` and the URL for the requested format. Treat null as unknown.

For a search-only request, return a shortlist with IDs, dimensions, triangle
counts, previews, and credit. Do not download files or edit the project.

## 3. Download the selected files

Choose the project's asset directory. Use the paths printed by the CLI.
Relative output paths resolve from the current working directory.

```sh
node scripts/search_assets.mjs download LPW-00003 --out public/models
node scripts/search_assets.mjs download LPW-00002 LPW-00003 --format blend --out art
node scripts/search_assets.mjs download LPW-00003 --format preview --out previews
```

- Prefer the self-contained `.glb` for runtime use. Choose `.blend` for editing.
- Use `--format all` for GLB, Blender source, and the PNG preview.
- The CLI creates the directory and refuses to overwrite existing files.
- For a web prototype, pass the exact Hugging Face resolve URL from `glb_url`
  to the loader. Do not save temporary redirect URLs. Prefer local files for releases.

## 4. Place the model

Read the matching section of [engine-recipes.md](references/engine-recipes.md)
before writing Three.js, R3F, Godot, Unity, Babylon.js, or Blender code.

Start at scale 1. glTF 2.0 uses meters and Y-up. Let the importer convert axes.
For floor-standing props, verify the lowest point sits on the support surface.
If a target height is specified, scale uniformly, then ground the model again.
For wall or ceiling props, align the mounting face instead.

Verify the file loads in the target scene. Check scale, contact, orientation,
lighting, and materials. Report any checks you could not run.

## 5. Include attribution

Always credit **daftAI / Lowpoly World**, link to the
[dataset](https://huggingface.co/datasets/daftAI2026/lowpoly-world-assets)
and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and state what
changed or that nothing changed. Record the selected names and IDs.
Use the [credit snippet](references/engine-recipes.md#attribution) in the
project README, credits screen, or UI footer. Include it in the handoff too.
