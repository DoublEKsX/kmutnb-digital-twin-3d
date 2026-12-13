# KMUTNB Campus — Interactive Web 3D Digital Twin

A Three.js (`r170`) Web 3D Digital Twin of the **KMUTNB Faculty of Engineering Campus (Buildings 81–89)** featuring calibrated `.glb` loading, `THREE.Group` joint articulation, dual Perspective / Isometric Orthographic cameras, 3D-projected HTML telemetry overlays, and `<5px` drag-guarded raycast part inspection.

## Features Implemented
- **01 · Renderer & Lighting Setup:** `WebGLRenderer` with `ACESFilmicToneMapping`, `THREE.SRGBColorSpace`, `PCFSoftShadowMap`, `PMREMGenerator` + `RoomEnvironment` IBL, soft-shadow key light, and responsive window resize for both cameras.
- **02 · Load, Calibrate & Articulate `.glb`:** Loads `assets/kmutnb-campus.glb` (or any user-dropped `.glb`) via `GLTFLoader`, normalizes scale to `2.00 m` and centers/grounds it via `Box3`, and articulates the 3-blade rooftop wind turbine (`Turbine_Rotor`) on Building 86 around its Z-axis shaft inside a `THREE.Group` pivot joint.
- **03 Dual Camera & Telemetry Overlay:** Toggles between `PerspectiveCamera` and `OrthographicCamera` (isometric view), projects a live HTML telemetry badge onto the moving joint, and supports smooth `lerp` camera focus transitions.
- **04 Raycasting:** `<5px` pointer drag guard (`pointerdown` → `pointerup`) prevents orbit/pan drags from triggering part selection, while clean clicks highlight the part and display triangle count, dimensions, and material metadata.

## How to Run Locally
```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8766
```
Then open `http://localhost:8766/`. You can also drag-and-drop your own Week 2 `.glb` file directly onto the viewport or click **Load .glb**.

---

## AI Code Audit Log (Bugs Caught & Fixed)

1. **Deprecated `renderer.outputEncoding = THREE.sRGBEncoding`**
   - *Bug:* Older AI snippets emitted `THREE.sRGBEncoding` and `outputEncoding`, which are removed/ignored in modern Three.js (`r152+`), resulting in washed-out linear colors.
   - *Fix:* Replaced with `renderer.outputColorSpace = THREE.SRGBColorSpace`.

2. **`OrthographicCamera` Aspect Distortion on Window Resize**
   - *Bug:* Resize handlers often only update `perspectiveCamera.aspect`, causing the `OrthographicCamera` view to stretch or squash when the window resizes.
   - *Fix:* Recalculated `left`, `right`, `top`, `bottom` from `ORTHO_FRUSTUM * aspect / 2` and called `orthoCamera.updateProjectionMatrix()` on every resize.

3. **Broken Sub-Part Transform & Off-Axis Pivot in `THREE.Group` Joint**
   - *Bug:* Using `jointGroup.add(part)` breaks world transforms, and pivoting around `Box3.getCenter()` swings asymmetric sub-parts (like a cantilevered boom or 3-blade hub) off-axis.
   - *Fix:* Positioned `jointGroup` at `targetPart.getWorldPosition(pivot)` (the shaft/node origin) and used `jointGroup.attach(targetPart)` to keep the exact assembled world transform.

4. **Shared Material Mutation & Orbit-Drag False Picks**
   - *Bug:* Raycasting on `click` fired at the end of camera orbit drags, and setting `mesh.material.emissive` directly highlighted every other mesh sharing that material.
   - *Fix:* Added a `< 5px` `pointerdown` → `pointerup` distance guard and cloned the mesh's base material (`baseMat.clone()`) on selection, restoring `userData.baseMaterial` on deselect.

5. **`PMREMGenerator` / `RoomEnvironment` Memory Leak**
   - *Bug:* Creating `RoomEnvironment` and `PMREMGenerator` without disposing intermediate resources leaves GPU render targets allocated.
   - *Fix:* Called `roomEnv.dispose()` and `pmremGenerator.dispose()` immediately after assigning `scene.environment`.

6. **3D Telemetry Label Orbiting With Rotating Blades**
   - *Bug:* Attaching the 3D-projected HTML anchor directly inside the spinning `jointGroup` caused the label to orbit in circles as the blades rotated.
   - *Fix:* Anchored `telemetryAnchor` to `twinRoot` at `(pivot.x, partBox.max.y + 0.05, pivot.z)` so the status badge stays steady above the turbine.
