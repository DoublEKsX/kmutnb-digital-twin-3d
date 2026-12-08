import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// =========================================================
// 01 · Renderer, RoomEnvironment IBL, Lighting & Resize
// =========================================================
const viewport = document.getElementById('viewport');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f1623);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
const roomEnv = new RoomEnvironment();
const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
scene.environment = envRT.texture;
roomEnv.dispose();
pmremGenerator.dispose();

// Key directional light with soft shadows + subtle rim fill
const keyLight = new THREE.DirectionalLight(0xfff6e8, 2.2);
keyLight.position.set(3.5, 5.5, 4.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 16;
keyLight.shadow.camera.left = -2.5;
keyLight.shadow.camera.right = 2.5;
keyLight.shadow.camera.top = 2.5;
keyLight.shadow.camera.bottom = -2.5;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x7dd3fc, 0.6);
fillLight.position.set(-4.0, 2.5, -3.5);
scene.add(fillLight);

// Ground calibration stage (2.0m reference grid + shadow-receiving floor)
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(4.5, 64),
  new THREE.MeshStandardMaterial({ color: 0x161f2e, roughness: 0.85, metalness: 0.1 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(4.0, 16, 0x38bdf8, 0x263449);
grid.position.y = 0.002;
scene.add(grid);

// =========================================================
// 03 · Dual Camera (Perspective + Isometric Orthographic)
// =========================================================
const DEFAULT_TARGET = new THREE.Vector3(0.15, 0.35, 0);
const DEFAULT_PERSP_POS = new THREE.Vector3(1.85, 1.55, 2.1);
// True isometric angle: 45° azimuth, 35.264° (atan(1/sqrt(2))) elevation
const DEFAULT_ORTHO_POS = new THREE.Vector3(2.35, 2.55, 2.2);
const ORTHO_FRUSTUM = 2.4;

let aspect = window.innerWidth / window.innerHeight;

const perspectiveCamera = new THREE.PerspectiveCamera(45, aspect, 0.05, 100);
perspectiveCamera.position.copy(DEFAULT_PERSP_POS);

const orthoCamera = new THREE.OrthographicCamera(
  (-ORTHO_FRUSTUM * aspect) / 2,
  (ORTHO_FRUSTUM * aspect) / 2,
  ORTHO_FRUSTUM / 2,
  -ORTHO_FRUSTUM / 2,
  0.05,
  100
);
orthoCamera.position.copy(DEFAULT_ORTHO_POS);

let activeCamera = perspectiveCamera;

const controls = new OrbitControls(activeCamera, renderer.domElement);
controls.target.copy(DEFAULT_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.6;
controls.maxDistance = 14;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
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

// Smooth Lerp Camera Focus
let focusGoal = null;
function startCameraLerp(pos, target) {
  focusGoal = {
    pos: pos.clone(),
    target: target.clone()
  };
}
controls.addEventListener('start', () => {
  focusGoal = null; // User drag takes immediate priority
});

// =========================================================
// 02 · Load, Calibrate (Box3 -> 2.0m) & Articulate .glb
// =========================================================
const loader = new GLTFLoader();
const twinRoot = new THREE.Group();
scene.add(twinRoot);

let jointGroup = null;
let telemetryAnchor = null;
let statusSensorMesh = null;
let pickableMeshes = [];
let jointPlaying = true;
let simTempC = 48;
let jointSpeed = 1.0;

function getThermalState(tempC) {
  if (tempC >= 80) return { label: 'CRITICAL', hex: 0xef4444, css: '#ef4444' };
  if (tempC >= 65) return { label: 'WARNING', hex: 0xf59e0b, css: '#f59e0b' };
  return { label: 'NORMAL', hex: 0x22c55e, css: '#22c55e' };
}

function applyThermalVisuals(tempC) {
  const st = getThermalState(tempC);
  jointSpeed = 0.4 + ((tempC - 30) / 65) * 2.4;
  document.getElementById('sim-status').textContent = `${st.label} · ${tempC}°C`;
  document.getElementById('sim-status').style.color = st.css;
  const tlDot = document.querySelector('.tl-dot');
  if (tlDot) {
    tlDot.style.background = st.css;
    tlDot.style.boxShadow = `0 0 8px ${st.css}`;
  }
  if (statusSensorMesh && statusSensorMesh !== selectedMesh && statusSensorMesh.material?.emissive) {
    statusSensorMesh.material.emissive.setHex(st.hex);
    statusSensorMesh.material.emissiveIntensity = 0.55;
  }
}

function clearCurrentAsset() {
  clearSelection();
  while (twinRoot.children.length > 0) {
    twinRoot.remove(twinRoot.children[0]);
  }
  jointGroup = null;
  telemetryAnchor = null;
  statusSensorMesh = null;
  pickableMeshes = [];
}

function findArticulatedPart(root) {
  const preferredNames = ['Turret_Joint', 'Rotor_Arm', 'Rotor', 'Arm', 'Head'];
  for (const name of preferredNames) {
    const found = root.getObjectByName(name);
    if (found) return found;
  }
  // Fallback for arbitrary Week 2 AI .glb: pick first non-root child mesh
  let fallback = null;
  root.traverse((obj) => {
    if (!fallback && obj !== root && obj.isMesh) {
      fallback = obj;
    }
  });
  return fallback;
}

function loadAsset(url, labelText) {
  document.getElementById('asset-subtitle').textContent = `Loading ${labelText}…`;
  loader.load(
    url,
    (gltf) => {
      clearCurrentAsset();
      const model = gltf.scene;

      // Enable shadows & collect pickable meshes
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.userData.baseMaterial = obj.material;
          pickableMeshes.push(obj);
        }
      });

      // Calibrate: fit largest dimension to 2.0m, center X/Z at 0, ground min.y at 0
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
      const scale = 2.0 / maxDim;
      model.scale.setScalar(scale);
      model.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const center = scaledBox.getCenter(new THREE.Vector3());
      model.position.set(-center.x, -scaledBox.min.y, -center.z);
      twinRoot.add(model);
      twinRoot.updateMatrixWorld(true);

      document.getElementById('cal-scale').textContent = `${scale.toFixed(3)}x`;
      document.getElementById('asset-subtitle').textContent = `${labelText} · Calibrated 2.00m`;

      // Articulate mechanical sub-part via THREE.Group joint
      const targetPart = findArticulatedPart(model);
      if (targetPart && targetPart.parent) {
        const partBox = new THREE.Box3().setFromObject(targetPart);
        const pivot = new THREE.Vector3();
        targetPart.getWorldPosition(pivot);
        jointGroup = new THREE.Group();
        jointGroup.name = `${targetPart.name || 'SubPart'}_Joint`;
        jointGroup.position.copy(pivot);
        twinRoot.add(jointGroup);
        jointGroup.attach(targetPart);

        // Anchor for 3D-projected HTML telemetry badge
        telemetryAnchor = new THREE.Object3D();
        telemetryAnchor.position.set(0, partBox.getSize(new THREE.Vector3()).y * 0.65 + 0.12, 0);
        jointGroup.add(telemetryAnchor);

        document.getElementById('joint-name').textContent = targetPart.name || 'Mechanical_Part';
        document.getElementById('tl-title').textContent = (targetPart.name || 'JOINT').toUpperCase();
        statusSensorMesh = model.getObjectByName('Scanner_Boom') || targetPart;
        if (statusSensorMesh.isMesh && statusSensorMesh.material?.clone) {
          statusSensorMesh.material = statusSensorMesh.material.clone();
          statusSensorMesh.userData.baseMaterial = statusSensorMesh.material;
        }
        applyThermalVisuals(simTempC);
      } else {
        telemetryAnchor = new THREE.Object3D();
        telemetryAnchor.position.set(0, 1.8, 0);
        twinRoot.add(telemetryAnchor);
        document.getElementById('joint-name').textContent = 'None';
      }
    },
    undefined,
    (err) => {
      console.error('GLTFLoader error:', err);
      document.getElementById('asset-subtitle').textContent = `Failed to load ${labelText}`;
    }
  );
}

loadAsset('assets/kmutnb-campus.glb', 'assets/kmutnb-campus.glb');

// =========================================================
// 04 · <5px Drag-Guarded Raycast Picking & Part Inspector
// =========================================================
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let downXY = { x: 0, y: 0 };
let selectedMesh = null;

function clearSelection() {
  if (selectedMesh && selectedMesh.userData.baseMaterial) {
    selectedMesh.material = selectedMesh.userData.baseMaterial;
  }
  selectedMesh = null;
  document.getElementById('part-empty').classList.remove('hidden');
  document.getElementById('part-details').classList.add('hidden');
}

function selectPart(mesh) {
  clearSelection();
  selectedMesh = mesh;

  // Clone material before applying highlight so shared materials are untouched
  const baseMat = mesh.userData.baseMaterial;
  if (baseMat && baseMat.clone) {
    const hiMat = baseMat.clone();
    if (hiMat.emissive) {
      hiMat.emissive.setHex(0x0ea5e9);
      hiMat.emissiveIntensity = 0.45;
    }
    mesh.material = hiMat;
  }

  const box = new THREE.Box3().setFromObject(mesh);
  const sz = box.getSize(new THREE.Vector3());
  const geom = mesh.geometry;
  const triCount = geom.index
    ? geom.index.count / 3
    : geom.attributes.position.count / 3;

  document.getElementById('part-name').textContent = mesh.name || mesh.parent?.name || 'Unnamed Mesh';
  document.getElementById('part-tris').textContent = `${Math.round(triCount)}`;
  document.getElementById('part-dims').textContent =
    `${sz.x.toFixed(2)} × ${sz.y.toFixed(2)} × ${sz.z.toFixed(2)} m`;
  document.getElementById('part-mat').textContent = baseMat?.name || baseMat?.type || 'Standard';

  document.getElementById('part-empty').classList.add('hidden');
  document.getElementById('part-details').classList.remove('hidden');
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  downXY = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  // <5px drag guard so orbit/pan drags do not trigger raycast picking
  if (Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) >= 5) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNDC, activeCamera);
  const hits = raycaster.intersectObjects(pickableMeshes, false);
  if (hits.length > 0) {
    selectPart(hits[0].object);
  } else {
    clearSelection();
  }
});

// =========================================================
// UI Bindings & Drag-and-Drop Custom .glb Support
// =========================================================
const btnPersp = document.getElementById('btn-cam-persp');
const btnOrtho = document.getElementById('btn-cam-ortho');

function switchCamera(mode) {
  const prevTarget = controls.target.clone();
  if (mode === 'ortho') {
    activeCamera = orthoCamera;
    orthoCamera.position.copy(DEFAULT_ORTHO_POS);
    btnOrtho.classList.add('active');
    btnPersp.classList.remove('active');
  } else {
    activeCamera = perspectiveCamera;
    perspectiveCamera.position.copy(DEFAULT_PERSP_POS);
    btnPersp.classList.add('active');
    btnOrtho.classList.remove('active');
  }
  controls.object = activeCamera;
  controls.target.copy(prevTarget);
  controls.update();
}

btnPersp.addEventListener('click', () => switchCamera('persp'));
btnOrtho.addEventListener('click', () => switchCamera('ortho'));

document.getElementById('btn-reset-cam').addEventListener('click', () => {
  const defPos = activeCamera === orthoCamera ? DEFAULT_ORTHO_POS : DEFAULT_PERSP_POS;
  startCameraLerp(defPos, DEFAULT_TARGET);
});

function focusNamedPart(prefix) {
  const match = pickableMeshes.find((m) => (m.name || '').startsWith(prefix));
  if (!match) return;
  selectPart(match);
  const box = new THREE.Box3().setFromObject(match);
  const center = box.getCenter(new THREE.Vector3());
  const offset = activeCamera.position.clone().sub(controls.target).normalize().multiplyScalar(1.45);
  startCameraLerp(center.clone().add(offset), center);
}

document.getElementById('btn-focus-86').addEventListener('click', () => focusNamedPart('Building_86'));
document.getElementById('btn-focus-81').addEventListener('click', () => focusNamedPart('Building_81'));

let showTelemetryPin = true;
const telemetryLabel = document.getElementById('telemetry-label');
document.getElementById('btn-toggle-label').addEventListener('click', function () {
  showTelemetryPin = !showTelemetryPin;
  this.classList.toggle('active', showTelemetryPin);
  if (!showTelemetryPin) telemetryLabel.classList.add('hidden');
});

document.getElementById('btn-play').addEventListener('click', function () {
  jointPlaying = !jointPlaying;
  this.textContent = jointPlaying ? 'Pause' : 'Play';
  this.classList.toggle('active', jointPlaying);
});

document.getElementById('joint-speed').addEventListener('input', (e) => {
  simTempC = parseInt(e.target.value, 10);
  applyThermalVisuals(simTempC);
});

document.getElementById('btn-focus-part').addEventListener('click', () => {
  if (!selectedMesh) return;
  const box = new THREE.Box3().setFromObject(selectedMesh);
  const center = box.getCenter(new THREE.Vector3());
  const offset = activeCamera.position.clone().sub(controls.target).normalize().multiplyScalar(1.8);
  startCameraLerp(center.clone().add(offset), center);
});

document.getElementById('btn-clear-part').addEventListener('click', clearSelection);

// Custom .glb upload & drag-drop
document.getElementById('glb-upload').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const objUrl = URL.createObjectURL(file);
  loadAsset(objUrl, file.name);
});

window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
  if (file && /\.(glb|gltf)$/i.test(file.name)) {
    const objUrl = URL.createObjectURL(file);
    loadAsset(objUrl, file.name);
  }
});

// =========================================================
// Render Loop & 3D-Projected Telemetry Overlay
// =========================================================
const projVec = new THREE.Vector3();
const clock = new THREE.Clock();

function updateTelemetryOverlay(angleDeg) {
  if (!showTelemetryPin || !telemetryAnchor) {
    telemetryLabel.classList.add('hidden');
    return;
  }
  telemetryAnchor.getWorldPosition(projVec);
  projVec.project(activeCamera);

  if (projVec.z > 1 || projVec.z < -1) {
    telemetryLabel.classList.add('hidden');
    return;
  }

  const x = (projVec.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
  telemetryLabel.classList.remove('hidden');
  telemetryLabel.style.left = `${x.toFixed(1)}px`;
  telemetryLabel.style.top = `${y.toFixed(1)}px`;

  const st = getThermalState(simTempC);
  const rpm = jointPlaying ? Math.round(jointSpeed * 42) : 0;
  document.getElementById('tl-metrics').textContent = `${angleDeg}° · ${simTempC}°C · ${rpm} RPM · ${st.label}`;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();

  // Articulate joint group
  if (jointGroup && jointPlaying) {
    jointGroup.rotation.y += dt * 0.85 * jointSpeed;
  }
  const angleDeg = jointGroup
    ? (((jointGroup.rotation.y * 180) / Math.PI) % 360).toFixed(1)
    : '0.0';
  document.getElementById('joint-angle').textContent = `${angleDeg}°`;

  // Smooth camera lerp focus
  if (focusGoal) {
    const alpha = 1 - Math.exp(-6 * dt);
    activeCamera.position.lerp(focusGoal.pos, alpha);
    controls.target.lerp(focusGoal.target, alpha);
    if (
      activeCamera.position.distanceTo(focusGoal.pos) < 0.01 &&
      controls.target.distanceTo(focusGoal.target) < 0.01
    ) {
      focusGoal = null;
    }
  }

  controls.update();
  updateTelemetryOverlay(angleDeg);
  renderer.render(scene, activeCamera);
}

animate();
