import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);

// =========================================================
// 01 · Renderer, RoomEnvironment IBL, Lighting & Resize
// =========================================================
const viewport = $('viewport');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true, // transparent canvas -> CSS gradient sky behind the scene
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const pmremGenerator = new THREE.PMREMGenerator(renderer);
const roomEnv = new RoomEnvironment();
scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
scene.environmentIntensity = 0.85;
roomEnv.dispose();
pmremGenerator.dispose();

const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.35);
scene.add(hemiLight);

// Sun: shadow frustum sized to the calibrated 2.0 m model
const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.4);
keyLight.position.set(2.6, 4.2, 1.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(4096, 4096);
const sc = keyLight.shadow.camera;
sc.near = 0.5;
sc.far = 12;
sc.left = -1.8;
sc.right = 1.8;
sc.top = 1.8;
sc.bottom = -1.8;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.003;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.5);
rimLight.position.set(-3, 2, -3);
scene.add(rimLight);

// Stage floor + faint 2.0 m reference grid
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(3.6, 96),
  new THREE.MeshStandardMaterial({ color: 0x172131, roughness: 0.92, metalness: 0.05 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.002;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(7.2, 36, 0x38bdf8, 0x2a3a52);
grid.material.transparent = true;
grid.material.opacity = 0.28;
grid.position.y = -0.001;
scene.add(grid);

// =========================================================
// 03 · Dual Camera (Perspective + true Isometric Orthographic)
// =========================================================
const DEFAULT_TARGET = new THREE.Vector3(0, 0.32, -0.05);
const DEFAULT_PERSP_POS = new THREE.Vector3(1.95, 1.55, 2.35);
// (1,1,1) direction = 45° azimuth, 35.264° (atan(1/sqrt(2))) elevation
const ISO_DIR = new THREE.Vector3(1, 1, 1).normalize();
const DEFAULT_ORTHO_POS = DEFAULT_TARGET.clone().add(ISO_DIR.clone().multiplyScalar(4));
const ORTHO_FRUSTUM = 2.5;

let aspect = window.innerWidth / window.innerHeight;

const perspectiveCamera = new THREE.PerspectiveCamera(42, aspect, 0.02, 60);
perspectiveCamera.position.copy(DEFAULT_PERSP_POS);

const orthoCamera = new THREE.OrthographicCamera(
  (-ORTHO_FRUSTUM * aspect) / 2,
  (ORTHO_FRUSTUM * aspect) / 2,
  ORTHO_FRUSTUM / 2,
  -ORTHO_FRUSTUM / 2,
  0.05,
  60
);
orthoCamera.position.copy(DEFAULT_ORTHO_POS);

let activeCamera = perspectiveCamera;

const controls = new OrbitControls(activeCamera, renderer.domElement);
controls.target.copy(DEFAULT_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.25;
controls.maxDistance = 9;
controls.maxPolarAngle = Math.PI / 2 - 0.03;
controls.update();

window.addEventListener('resize', () => {
  aspect = window.innerWidth / window.innerHeight;
  perspectiveCamera.aspect = aspect;
  perspectiveCamera.updateProjectionMatrix();

  orthoCamera.left = (-ORTHO_FRUSTUM * aspect) / 2;
  orthoCamera.right = (ORTHO_FRUSTUM * aspect) / 2;
  orthoCamera.top = ORTHO_FRUSTUM / 2;
  orthoCamera.bottom = -ORTHO_FRUSTUM / 2;
  orthoCamera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Smooth lerp camera focus (position + target, plus zoom for ortho)
let focusGoal = null;
function startCameraLerp(pos, target, zoom = 1) {
  focusGoal = { pos: pos.clone(), target: target.clone(), zoom };
}
controls.addEventListener('start', () => {
  focusGoal = null; // user input always wins over the animation
});

function goOverview() {
  if (activeCamera.isOrthographicCamera) startCameraLerp(DEFAULT_ORTHO_POS, DEFAULT_TARGET, 1);
  else startCameraLerp(DEFAULT_PERSP_POS, DEFAULT_TARGET);
}

function focusOnGroup(group) {
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 0.05);
  const dir = activeCamera.position.clone().sub(controls.target).normalize();

  if (activeCamera.isOrthographicCamera) {
    const zoom = THREE.MathUtils.clamp(ORTHO_FRUSTUM / (radius * 2.8), 1, 8);
    startCameraLerp(center.clone().add(dir.multiplyScalar(4)), center, zoom);
  } else {
    const halfFov = THREE.MathUtils.degToRad(perspectiveCamera.fov * 0.5);
    const dist = Math.max((radius / Math.sin(halfFov)) * 1.75, controls.minDistance);
    startCameraLerp(center.clone().add(dir.multiplyScalar(dist)), center);
  }
}

// =========================================================
// 02 · Load, Calibrate (Box3 -> 2.0m) & Articulate .glb
// =========================================================
const loader = new GLTFLoader();
const twinRoot = new THREE.Group();
twinRoot.userData.isPartContainer = true;
scene.add(twinRoot);

let jointGroup = null;
let jointAxis = 'y';
let telemetryAnchor = null;
let statusSensorMesh = null;
let pickableMeshes = [];
let calibrationScale = 1;
let jointPlaying = true;
let simTempC = 48;
let jointSpeed = 1.0;

let selectedGroup = null;
let highlighted = [];
let tagRecords = [];

function getThermalState(tempC) {
  if (tempC >= 80) return { label: 'CRITICAL', hex: 0xef4444, css: '#ef4444' };
  if (tempC >= 65) return { label: 'WARNING', hex: 0xf59e0b, css: '#f59e0b' };
  return { label: 'NORMAL', hex: 0x22c55e, css: '#22c55e' };
}

function applyThermalVisuals(tempC) {
  const st = getThermalState(tempC);
  jointSpeed = 0.4 + ((tempC - 30) / 65) * 2.4;
  $('sim-status').textContent = `${st.label} · ${tempC}°C`;
  $('sim-status').style.color = st.css;
  const tlDot = document.querySelector('.tl-dot');
  if (tlDot) {
    tlDot.style.background = st.css;
    tlDot.style.boxShadow = `0 0 8px ${st.css}`;
  }
  // Always update the base material so the colour survives selection highlight
  const base = statusSensorMesh?.userData.baseMaterial;
  if (base?.emissive) {
    base.emissive.setHex(st.hex);
    base.emissiveIntensity = 0.7;
  }
}

function hasAncestorFlag(obj, key, value) {
  let o = obj;
  while (o) {
    if (o.userData && o.userData[key] === value) return true;
    o = o.parent;
  }
  return false;
}

function resolvePartGroup(obj) {
  let o = obj;
  while (o.parent && !o.parent.userData.isPartContainer) o = o.parent;
  return o;
}

function clearCurrentAsset() {
  clearSelection();
  while (twinRoot.children.length > 0) twinRoot.remove(twinRoot.children[0]);
  jointGroup = null;
  jointAxis = 'y';
  telemetryAnchor = null;
  statusSensorMesh = null;
  pickableMeshes = [];
  tagRecords = [];
  $('tags-layer').innerHTML = '';
  $('dock-buttons').innerHTML = '';
  $('dock').classList.add('hidden');
}

function findArticulatedPart(root) {
  const preferredNames = ['Turbine_Rotor', 'Wind_Rotor', 'Turret_Joint', 'Rotor_Arm', 'Rotor', 'Arm', 'Head'];
  for (const name of preferredNames) {
    const found = root.getObjectByName(name);
    if (found) return found;
  }
  let fallback = null;
  root.traverse((obj) => {
    if (!fallback && obj !== root && obj.isMesh) fallback = obj;
  });
  return fallback;
}

function loadAsset(url, labelText) {
  $('asset-subtitle').textContent = `Loading ${labelText}…`;
  $('loader').classList.remove('done');
  loader.load(
    url,
    (gltf) => {
      clearCurrentAsset();
      const model = gltf.scene;
      model.userData.isPartContainer = true;
      // A single wrapper node (e.g. "KMUTNB_Engineering_Campus") is also a container
      if (model.children.length === 1 && model.children[0].children.length > 0) {
        model.children[0].userData.isPartContainer = true;
      }

      model.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = !hasAncestorFlag(obj, 'castShadow', false);
        obj.receiveShadow = true;
        obj.userData.baseMaterial = obj.material;
        if (!hasAncestorFlag(obj, 'pickable', false)) pickableMeshes.push(obj);
      });

      // Calibrate: largest dimension -> 2.0 m, centre X/Z, ground min.y at 0
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
      calibrationScale = 2.0 / maxDim;
      model.scale.setScalar(calibrationScale);
      model.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const center = scaledBox.getCenter(new THREE.Vector3());
      model.position.set(-center.x, -scaledBox.min.y, -center.z);
      twinRoot.add(model);
      twinRoot.updateMatrixWorld(true);

      $('cal-scale').textContent = `${calibrationScale.toFixed(4)}x`;
      $('asset-subtitle').textContent = `${labelText} · Calibrated 2.00 m`;

      // Articulate a mechanical sub-part through a THREE.Group pivot joint
      const targetPart = findArticulatedPart(model);
      if (targetPart && targetPart.parent) {
        const partBox = new THREE.Box3().setFromObject(targetPart);
        const pivot = new THREE.Vector3();
        targetPart.getWorldPosition(pivot); // pivot on node origin (rotation axis)
        jointAxis = targetPart.userData?.axis || (targetPart.name?.includes('Rotor') ? 'z' : 'y');
        jointGroup = new THREE.Group();
        jointGroup.name = `${targetPart.name || 'SubPart'}_Joint`;
        jointGroup.userData.isPartContainer = true;
        jointGroup.position.copy(pivot);
        twinRoot.add(jointGroup);
        jointGroup.attach(targetPart); // keeps world transform

        // Keep telemetry anchor steady above the wind turbine rather than orbiting with the blades
        telemetryAnchor = new THREE.Object3D();
        telemetryAnchor.position.set(pivot.x, partBox.max.y + 0.05, pivot.z);
        twinRoot.add(telemetryAnchor);

        $('joint-name').textContent = `${targetPart.name || 'SubPart'} (${jointAxis.toUpperCase()})`;
        $('tl-title').textContent = (targetPart.name || 'JOINT').toUpperCase();

        statusSensorMesh = model.getObjectByName('Wind_Beacon') || model.getObjectByName('Scanner_Boom') || (targetPart.isMesh ? targetPart : null);
        if (statusSensorMesh?.isMesh && statusSensorMesh.material?.clone) {
          statusSensorMesh.material = statusSensorMesh.material.clone();
          statusSensorMesh.userData.baseMaterial = statusSensorMesh.material;
        }
        applyThermalVisuals(simTempC);
      } else {
        telemetryAnchor = new THREE.Object3D();
        telemetryAnchor.position.set(0, 1.2, 0);
        twinRoot.add(telemetryAnchor);
        $('joint-name').textContent = 'None';
      }

      buildTags(model);
      $('loader').classList.add('done');
    },
    undefined,
    (err) => {
      console.error('GLTFLoader error:', err);
      $('asset-subtitle').textContent = `Failed to load ${labelText}`;
      $('loader').classList.add('done');
    }
  );
}

// =========================================================
// Building tags (3D-projected HTML) + bottom dock
// =========================================================
function makeDockBtn(text, onClick) {
  const b = document.createElement('button');
  b.className = 'dock-btn';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

function buildTags(model) {
  const layer = $('tags-layer');
  const dock = $('dock-buttons');
  layer.innerHTML = '';
  dock.innerHTML = '';
  tagRecords = [];

  const allBtn = makeDockBtn('All', () => {
    clearSelection();
    goOverview();
  });
  allBtn.dataset.all = '1';
  dock.appendChild(allBtn);

  const groups = [];
  model.traverse((o) => {
    if (o.userData && o.userData.label) groups.push(o);
  });
  groups.sort((a, b) => String(a.userData.label).localeCompare(String(b.userData.label), undefined, { numeric: true }));

  for (const g of groups) {
    const box = new THREE.Box3().setFromObject(g);
    const anchor = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);

    const el = document.createElement('button');
    el.className = 'bldg-tag';
    el.textContent = g.userData.label;
    el.title = g.userData.title || g.name;
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      selectGroup(g, null, true);
    });
    layer.appendChild(el);
    tagRecords.push({ group: g, el, anchor });

    const b = makeDockBtn(g.userData.label, () => selectGroup(g, null, true));
    b.title = g.userData.title || '';
    b.dataset.label = g.userData.label;
    dock.appendChild(b);
  }
  $('dock').classList.toggle('hidden', groups.length === 0);
  updateDockActive();
}

function updateDockActive() {
  document.querySelectorAll('.dock-btn').forEach((b) => {
    const isAll = b.dataset.all === '1';
    const active = isAll ? !selectedGroup : selectedGroup && selectedGroup.userData.label === b.dataset.label;
    b.classList.toggle('active', !!active);
  });
}

// =========================================================
// 04 · <5px Drag-Guarded Raycast Picking & Part Inspector
// =========================================================
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let downXY = { x: 0, y: 0 };
let pointerIsDown = false;

function clearSelection() {
  for (const m of highlighted) {
    const base = m.userData.baseMaterial;
    if (base && m.material !== base) {
      m.material.dispose();
      m.material = base;
    }
  }
  highlighted = [];
  selectedGroup = null;
  $('part-empty').classList.remove('hidden');
  $('part-details').classList.add('hidden');
  updateDockActive();
}

function selectGroup(group, clickedMesh = null, fly = false) {
  clearSelection();
  if (!group) return;
  selectedGroup = group;

  let tris = 0;
  let meshCount = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    meshCount++;
    const g = o.geometry;
    tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    // Clone before highlighting: GLTFLoader shares material instances across meshes
    const base = o.userData.baseMaterial || o.material;
    if (base && base.clone) {
      const hi = base.clone();
      if (hi.emissive) {
        hi.emissive.setHex(0x0ea5e9);
        hi.emissiveIntensity = 0.35;
      }
      o.material = hi;
      highlighted.push(o);
    }
  });

  const box = new THREE.Box3().setFromObject(group);
  const sz = box.getSize(new THREE.Vector3()).divideScalar(calibrationScale);
  const meta = group.userData || {};

  $('part-badge').textContent = meta.label || '◆';
  $('part-name').textContent = meta.title || group.name || 'Unnamed Part';
  $('part-dept').textContent = meta.dept || 'Sub-assembly';
  $('part-floors').textContent = meta.floors || '—';
  $('part-dims').textContent = `${sz.x.toFixed(1)} × ${sz.z.toFixed(1)} × ${sz.y.toFixed(1)} m`;
  $('part-sub').textContent = clickedMesh ? clickedMesh.name || '—' : '—';
  $('part-mat').textContent = clickedMesh ? clickedMesh.userData.baseMaterial?.name || '—' : '—';
  $('part-tris').textContent = `${meshCount} · ${Math.round(tris).toLocaleString()}`;

  $('part-empty').classList.add('hidden');
  $('part-details').classList.remove('hidden');
  updateDockActive();
  if (fly) focusOnGroup(group);
}

function pickAt(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, activeCamera);
  const hits = raycaster.intersectObjects(pickableMeshes, false);
  return hits.length ? hits[0].object : null;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  downXY = { x: e.clientX, y: e.clientY };
  pointerIsDown = true;
});

renderer.domElement.addEventListener('pointerup', (e) => {
  pointerIsDown = false;
  // <5px drag guard: orbit/pan drags never trigger a pick
  if (Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) >= 5) return;
  const hit = pickAt(e.clientX, e.clientY);
  if (hit) selectGroup(resolvePartGroup(hit), hit, false);
  else clearSelection();
});

// Hover preview (cursor + tooltip), evaluated once per frame
const hoverTip = $('hover-tip');
let hoverEvt = null;
renderer.domElement.addEventListener('pointermove', (e) => {
  hoverEvt = e;
});
renderer.domElement.addEventListener('pointerleave', () => {
  hoverEvt = null;
  hoverTip.classList.add('hidden');
  renderer.domElement.style.cursor = '';
});

function updateHover() {
  if (!hoverEvt) return;
  const e = hoverEvt;
  hoverEvt = null;
  if (pointerIsDown) {
    hoverTip.classList.add('hidden');
    return;
  }
  const hit = pickAt(e.clientX, e.clientY);
  if (hit) {
    const g = resolvePartGroup(hit);
    hoverTip.textContent = g.userData.title || g.name || hit.name;
    hoverTip.classList.remove('hidden');
    // Flip to the left of the cursor before running under the side panel
    const panelLeft = document.querySelector('.panel').getBoundingClientRect().left;
    const tipW = hoverTip.offsetWidth;
    const x = e.clientX + 14 + tipW > panelLeft - 8 ? e.clientX - 14 - tipW : e.clientX + 14;
    hoverTip.style.left = `${Math.max(8, x)}px`;
    hoverTip.style.top = `${e.clientY + 14}px`;
    renderer.domElement.style.cursor = 'pointer';
  } else {
    hoverTip.classList.add('hidden');
    renderer.domElement.style.cursor = '';
  }
}

// =========================================================
// UI Bindings
// =========================================================
const btnPersp = $('btn-cam-persp');
const btnOrtho = $('btn-cam-ortho');

function switchCamera(mode) {
  const prevTarget = controls.target.clone();
  focusGoal = null;
  if (mode === 'ortho') {
    activeCamera = orthoCamera;
    orthoCamera.position.copy(prevTarget).add(ISO_DIR.clone().multiplyScalar(4));
    orthoCamera.zoom = 1;
    orthoCamera.updateProjectionMatrix();
    btnOrtho.classList.add('active');
    btnPersp.classList.remove('active');
  } else {
    activeCamera = perspectiveCamera;
    perspectiveCamera.position.copy(DEFAULT_PERSP_POS).sub(DEFAULT_TARGET).add(prevTarget);
    btnPersp.classList.add('active');
    btnOrtho.classList.remove('active');
  }
  controls.object = activeCamera;
  controls.target.copy(prevTarget);
  controls.update();
}

btnPersp.addEventListener('click', () => switchCamera('persp'));
btnOrtho.addEventListener('click', () => switchCamera('ortho'));
$('btn-reset-cam').addEventListener('click', goOverview);

let showTelemetryPin = true;
const telemetryLabel = $('telemetry-label');
$('btn-toggle-label').addEventListener('click', function () {
  showTelemetryPin = !showTelemetryPin;
  this.classList.toggle('active', showTelemetryPin);
});

let showTags = true;
function toggleTags() {
  showTags = !showTags;
  $('btn-toggle-tags').classList.toggle('active', showTags);
}
$('btn-toggle-tags').addEventListener('click', toggleTags);

$('btn-play').addEventListener('click', function () {
  jointPlaying = !jointPlaying;
  this.textContent = jointPlaying ? 'Pause' : 'Play';
  this.classList.toggle('active', jointPlaying);
});

$('joint-speed').addEventListener('input', (e) => {
  simTempC = parseInt(e.target.value, 10);
  applyThermalVisuals(simTempC);
});

$('btn-focus-part').addEventListener('click', () => {
  if (selectedGroup) focusOnGroup(selectedGroup);
});
$('btn-clear-part').addEventListener('click', clearSelection);

window.addEventListener('keydown', (e) => {
  if (e.key === 'r' || e.key === 'R') goOverview();
  else if (e.key === 't' || e.key === 'T') toggleTags();
  else if (e.key === 'Escape') clearSelection();
});

// Custom .glb upload & drag-drop
$('glb-upload').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  loadAsset(URL.createObjectURL(file), file.name);
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
  if (file && /\.(glb|gltf)$/i.test(file.name)) loadAsset(URL.createObjectURL(file), file.name);
});

loadAsset('assets/kmutnb-campus.glb', 'assets/kmutnb-campus.glb');

// =========================================================
// Render loop: joint, lerp focus, projected overlays
// =========================================================
const projVec = new THREE.Vector3();
const clock = new THREE.Clock();

function projectToScreen(worldPos) {
  projVec.copy(worldPos).project(activeCamera);
  if (projVec.z > 1 || projVec.z < -1) return null;
  return {
    x: (projVec.x * 0.5 + 0.5) * window.innerWidth,
    y: (-projVec.y * 0.5 + 0.5) * window.innerHeight
  };
}

const anchorWorld = new THREE.Vector3();
function updateTelemetryOverlay(angleDeg) {
  if (!showTelemetryPin || !telemetryAnchor) {
    telemetryLabel.classList.add('hidden');
    return;
  }
  telemetryAnchor.getWorldPosition(anchorWorld);
  const p = projectToScreen(anchorWorld);
  if (!p) {
    telemetryLabel.classList.add('hidden');
    return;
  }
  telemetryLabel.classList.remove('hidden');
  // Keep the pill below the top HUD (label is drawn 125% of its height above the anchor)
  const hudBottom = document.querySelector('.hud-top').getBoundingClientRect().bottom;
  const minY = hudBottom + 8 + telemetryLabel.offsetHeight * 1.25;
  telemetryLabel.style.left = `${p.x.toFixed(1)}px`;
  telemetryLabel.style.top = `${Math.max(p.y, minY).toFixed(1)}px`;

  const st = getThermalState(simTempC);
  const rpm = jointPlaying ? Math.round(jointSpeed * 42) : 0;
  $('tl-metrics').textContent = `${angleDeg}° · ${simTempC}°C · ${rpm} RPM · ${st.label}`;
}

function updateTags() {
  const layer = $('tags-layer');
  layer.style.display = showTags ? 'block' : 'none';
  if (!showTags) return;
  for (const rec of tagRecords) {
    const p = projectToScreen(rec.anchor);
    if (!p) {
      rec.el.style.display = 'none';
      continue;
    }
    rec.el.style.display = 'block';
    rec.el.style.left = `${p.x.toFixed(1)}px`;
    rec.el.style.top = `${p.y.toFixed(1)}px`;
    rec.el.classList.toggle('selected', rec.group === selectedGroup);
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);

  if (jointGroup && jointPlaying) {
    const dir = jointAxis === 'z' ? -1.4 : 0.85;
    jointGroup.rotation[jointAxis] += dt * dir * jointSpeed;
  }
  const rawAngle = jointGroup ? (jointGroup.rotation[jointAxis] * 180) / Math.PI : 0;
  const angleDeg = (((rawAngle % 360) + 360) % 360).toFixed(1);
  $('joint-angle').textContent = `${angleDeg}°`;

  if (focusGoal) {
    const alpha = 1 - Math.exp(-6 * dt);
    activeCamera.position.lerp(focusGoal.pos, alpha);
    controls.target.lerp(focusGoal.target, alpha);
    let zoomDone = true;
    if (activeCamera.isOrthographicCamera) {
      activeCamera.zoom = THREE.MathUtils.lerp(activeCamera.zoom, focusGoal.zoom, alpha);
      activeCamera.updateProjectionMatrix();
      zoomDone = Math.abs(activeCamera.zoom - focusGoal.zoom) < 0.01;
    }
    if (
      zoomDone &&
      activeCamera.position.distanceTo(focusGoal.pos) < 0.005 &&
      controls.target.distanceTo(focusGoal.target) < 0.005
    ) {
      focusGoal = null;
    }
  }

  controls.update();
  updateHover();
  updateTelemetryOverlay(angleDeg);
  updateTags();
  renderer.render(scene, activeCamera);
}

animate();
