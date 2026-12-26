# Engine integration recipes

All Lowpoly World runtime assets ship as self-contained **glTF 2.0 binary (`.glb`)** files:
- **Units & axes**: Real-world meters (`dimensions_m`), glTF standard **+Y up**.
- **Grounding**: Floor-standing models are authored with their resting base at `y = 0`, though always verify via bounding box when scaling or placing on uneven terrain.
- **Materials**: PBR metallic-roughness (`Principled BSDF` compatible) with textures embedded inside the `.glb`—no external texture paths to wire up.

---

## Three.js

Use `GLTFLoader` with linear-to-sRGB color management (`THREE.SRGBColorSpace` + `ACESFilmicToneMapping`). Ground and optionally normalize height using `THREE.Box3`:

```js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

/**
 * Load a Lowpoly World GLB, optionally scale uniformly to targetHeight (meters),
 * and align its lowest point to y = supportY.
 */
export async function loadLowpolyAsset(url, { targetHeight = null, supportY = 0 } = {}) {
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;

  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  if (targetHeight != null) {
    const box = new THREE.Box3().setFromObject(root);
    const height = box.max.y - box.min.y;
    if (height > 0) {
      const s = targetHeight / height;
      root.scale.setScalar(s);
    }
  }

  root.updateMatrixWorld(true);
  const groundedBox = new THREE.Box3().setFromObject(root);
  root.position.y += supportY - groundedBox.min.y;
  return root;
}
```

Ensure the renderer uses modern glTF color output:

```js
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
```

---

## React Three Fiber (R3F)

Use `@react-three/drei`'s `useGLTF` together with `<Clone />` whenever placing multiple copies of the same asset (a bare `<primitive object={scene} />` can only exist in one scene slot at a time):

```jsx
import { Clone, useGLTF } from '@react-three/drei';

export function LowpolyProp({ url, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 }) {
  const { scene } = useGLTF(url);
  return (
    <Clone
      object={scene}
      position={position}
      rotation={rotation}
      scale={scale}
      castShadow
      receiveShadow
    />
  );
}

// Preload frequently used models at module scope:
useGLTF.preload('/models/LPW-00003-reed-dining-chair.glb');
```

---

## Babylon.js

```js
import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import '@babylonjs/loaders/glTF';

const result = await SceneLoader.ImportMeshAsync('', '/models/', 'LPW-00003-reed-dining-chair.glb', scene);
const root = result.meshes[0];
root.position.set(0, 0, 0);
```

---

## Godot 4

1. Place downloaded `.glb` files under `res://assets/models/`.
2. Godot 4 imports glTF 2.0 natively in meters (+Y up) with embedded PBR materials.
3. For static environment props, double-click the `.glb` in the FileSystem dock → **Physics → Generate Static Collider** (or attach a `CollisionShape3D` in an inherited scene) so player physics interact cleanly.

---

## Unity

Unity does not import `.glb` out of the box without a glTF loader package:
1. Install **glTFast** (`com.unity.cloud.gltfast`) via Unity Package Manager (Add package by name).
2. Drop `.glb` files into `Assets/Models/LowpolyWorld/`—glTFast automatically converts right-handed glTF coordinates to Unity's left-handed Y-up space in meters and extracts embedded PBR materials.
3. For editing geometry or custom LODs, download the paired `.blend` file (`--format blend`) instead.

---

## Blender

Import a `.glb` directly via Python (`bpy`) or open the paired `.blend` source file (`--format blend`) for full editability:

```python
import bpy

bpy.ops.import_scene.gltf(filepath="/path/to/LPW-00003-reed-dining-chair.glb")
```

Blender's glTF importer automatically converts glTF Y-up into Blender Z-up while preserving real-world meters and Principled BSDF materials.

---

## Attribution

All Lowpoly World models are licensed under **CC BY 4.0**. Include attribution in your project README, about/credits screen, or UI footer, and note whether you modified the assets.

### Markdown (README / docs)

```markdown
3D models from [Lowpoly World](https://huggingface.co/datasets/daftAI2026/lowpoly-world-assets) by **daftAI**, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Models used: `LPW-00003` (Reed Dining Chair) — unmodified.
```

### Compact UI / Game Credits

```text
3D Assets: daftAI / Lowpoly World (CC BY 4.0)
https://huggingface.co/datasets/daftAI2026/lowpoly-world-assets
```
