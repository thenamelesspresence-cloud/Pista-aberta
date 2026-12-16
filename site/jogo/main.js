import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import {
  configureCircuit,
  buildTrackScene,
  getPitLaneClearance,
  getTrackPosition,
  isInDrsZone,
  TRACK,
  setStartLightState,
  setTrackModels,
  updateTrackDecorations,
  updateTrackSurface
} from "./track.js";
import { createCar, getAiControls, resolveCarCollisions, updateCar } from "./physics.js";
import { CIRCUITS, loadCircuitAnchors } from "./circuits.js";
import { createRaceAudio } from "./audio.js";
import {
  calculatePitStopTime,
  createWeatherState,
  getTyreCompound,
  satisfiesCompoundRule,
  TYRE_COMPOUNDS,
  updateWeather
} from "./strategy.js";
import {
  CAREER_TEAMS,
  DEPARTMENTS,
  completeQualifying,
  completeRaceWeekend,
  createCareerState,
  exportCareer,
  generateQualifyingResults,
  getCareerDrivers,
  getSessionPoints,
  getSortedStandings,
  getTeamPerformance,
  importCareer,
  loadCareer,
  requestUpgrade,
  saveCareer,
  simulateQualifying,
  startNewSeason
} from "./career.js";

const canvas = document.getElementById("race-canvas");
const overlay = document.getElementById("game-overlay");
const startButton = document.getElementById("start-race");
const pauseButton = document.getElementById("pause-race");
const resetButton = document.getElementById("reset-race");
const cameraButton = document.getElementById("camera-cycle");
const cameraLabel = document.getElementById("camera-label");
const circuitSelect = document.getElementById("circuit-select");
const circuitName = document.getElementById("selected-circuit-name");
const weekendLabel = document.getElementById("weekend-label");
const pressedKeys = new Set();
const previewCareer = createCareerState({ driverName: "PILOTO", acronym: "PIL", teamId: "ferrari" });
let careerState = null;
let careerLoadError = "";
try {
  careerState = loadCareer();
} catch (error) {
  careerLoadError = error.message;
}
const careerCreatePanel = document.getElementById("career-create-panel");
const careerDashboard = document.getElementById("career-dashboard");
const gameLayout = document.getElementById("game-layout");
const careerSaveStatus = document.getElementById("career-save-status");
const aiDifficultySelect = document.getElementById("ai-difficulty");
const careerForm = document.getElementById("career-create-form");
const careerDriverNameInput = document.getElementById("career-driver-name");
const careerDriverAcronymInput = document.getElementById("career-driver-acronym");
const careerTeamSelect = document.getElementById("career-team-select");
const careerSeasonLabel = document.getElementById("career-season-label");
const careerEventFormat = document.getElementById("career-event-format");
const careerEventTitle = document.getElementById("career-event-title");
const careerEventLocation = document.getElementById("career-event-location");
const careerObjective = document.getElementById("career-objective");
const careerHotlapButton = document.getElementById("career-hotlap");
const careerSimQualifyingButton = document.getElementById("career-simulate-qualifying");
const careerSprintButton = document.getElementById("career-start-sprint");
const careerMainRaceButton = document.getElementById("career-start-race");
const careerLastResult = document.getElementById("career-last-result");
const careerSeasonComplete = document.getElementById("career-season-complete");
const careerSeasonSummary = document.getElementById("career-season-summary");
const careerContractOffers = document.getElementById("career-contract-offers");
const careerNewSeasonButton = document.getElementById("career-new-season");
const careerTeamName = document.getElementById("career-team-name");
const careerDriverDisplay = document.getElementById("career-driver-display");
const careerReputation = document.getElementById("career-reputation");
const careerPrestige = document.getElementById("career-prestige");
const careerResearch = document.getElementById("career-research");
const careerUpgradeAccess = document.getElementById("career-upgrade-access");
const careerUpgradeList = document.getElementById("career-upgrade-list");
const careerCalendar = document.getElementById("career-calendar");
const careerDriverStandings = document.getElementById("career-driver-standings");
const careerTeamStandings = document.getElementById("career-team-standings");
const careerExportButton = document.getElementById("career-export");
const careerImportTrigger = document.getElementById("career-import-trigger");
const careerImportFile = document.getElementById("career-import-file");

CIRCUITS.forEach(circuit => {
  const option = document.createElement("option");
  option.value = circuit.id;
  option.textContent = `${circuit.name}${circuit.sprint ? " · SPRINT" : ""}`;
  circuitSelect.append(option);
});
CAREER_TEAMS.forEach(team => {
  const option = document.createElement("option");
  option.value = team.id;
  option.textContent = team.name;
  careerTeamSelect.append(option);
});
let selectedCircuit = careerState ? CIRCUITS[careerState.round] : CIRCUITS[0];
configureCircuit(selectedCircuit);
let sessionType = "race";
let sessionLaps = 6;
let careerSessionCompleted = false;
let peakRaceHumidity = 0;
const dryCompoundsUsed = new Set();
const careerCircuit = state => CIRCUITS[Math.min(22, Math.max(0, state.round))];
const activeCareer = () => careerState || previewCareer;
let aiDifficulty = aiDifficultySelect.value || "competitive";

const rendererPixelRatio = Math.min(window.devicePixelRatio, 1.25);
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: rendererPixelRatio <= 1,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(rendererPixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

function createSkyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#1267b7");
  gradient.addColorStop(0.38, "#3fa7e6");
  gradient.addColorStop(0.68, "#ffd18b");
  gradient.addColorStop(1, "#a8dbd3");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalAlpha = 0.34;
  context.fillStyle = "#fff4d8";
  context.fillRect(75, 58, 110, 3);
  context.fillRect(310, 92, 130, 2);
  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createEnvironmentTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#47718b");
  gradient.addColorStop(0.42, "#b8d3d9");
  gradient.addColorStop(0.56, "#fff0ce");
  gradient.addColorStop(1, "#344c4a");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "rgba(255,244,218,.88)";
  context.fillRect(70, 95, 78, 20);
  context.fillRect(340, 70, 92, 28);
  context.fillStyle = "rgba(39,53,61,.8)";
  context.fillRect(205, 115, 64, 70);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9dc6c3, 850, 2600);
scene.environment = createEnvironmentTexture();
scene.environmentIntensity = 0.62;

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1600, 48, 24),
  new THREE.MeshBasicMaterial({
    map: createSkyTexture(),
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  })
);
sky.renderOrder = -1;
scene.add(sky);

const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 2400);
const cameraPosition = new THREE.Vector3();
const cameraTarget = new THREE.Vector3();
const desiredCameraPosition = new THREE.Vector3();
const desiredCameraTarget = new THREE.Vector3();
let cameraMode = 0;

scene.add(new THREE.HemisphereLight(0x73c7ff, 0x986842, 2.2));
scene.add(new THREE.AmbientLight(0xe9f3ff, 0.34));
const sunlight = new THREE.DirectionalLight(0xfff0cf, 4.1);
sunlight.position.set(-220, 320, -190);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -720;
sunlight.shadow.camera.right = 720;
sunlight.shadow.camera.top = 720;
sunlight.shadow.camera.bottom = -720;
sunlight.shadow.camera.near = 10;
sunlight.shadow.camera.far = 800;
sunlight.shadow.bias = -0.00015;
sunlight.shadow.autoUpdate = false;
scene.add(sunlight);
scene.userData.shadowLight = sunlight;
sunlight.target.position.set(0, 0, 100);
scene.add(sunlight.target);

buildTrackScene(scene);
sunlight.shadow.needsUpdate = true;

const vehicleModels = new Map();
const vehicleParts = new Map();
const teamCarPrototypes = new Map();
let vehicleModelTemplate = null;
const vehicleShadowGeometry = new THREE.PlaneGeometry(1, 1);
const vehicleShadowMaterial = new THREE.MeshBasicMaterial({
  color: 0x101419,
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
  toneMapped: false
});
let preparingSession = false;
const weatherState = createWeatherState(selectedCircuit);
TRACK.wetness = weatherState.humidity / 100;
updateTrackSurface(TRACK.wetness);
let pitStop = { phase: "idle", target: 0.5, remaining: 0, selectedTyre: "medium", resumeAfterStop: false };
let lastPitLap = -1;

let cars = [];
let raceRunning = false;
let raceFinished = false;
let startSequence = { active: false, elapsed: 0, litCount: 0, releaseDelay: 0 };
let elapsed = 0;
let visualTime = 0;
let previousFrame = 0;
let hudUpdateTimer = 0;
let lastAnnouncement = "";

const speedValue = document.getElementById("speed-value");
const speedBar = document.getElementById("speed-bar");
const positionValue = document.getElementById("position-value");
const lapValue = document.getElementById("lap-value");
const lapFraction = document.getElementById("lap-fraction");
const raceClock = document.getElementById("race-clock");
const lapClock = document.getElementById("lap-clock");
const bestLap = document.getElementById("best-lap");
const drsStatus = document.getElementById("drs-status");
const ersStatus = document.getElementById("ers-status");
const ersBar = document.getElementById("ers-bar");
const tractionState = document.getElementById("traction-state");
const energyMeter = document.querySelector(".game-energy-track");
const raceState = document.getElementById("race-state");
const standings = document.getElementById("race-standings");
const announcement = document.getElementById("game-announcement");
const overlayTitle = document.getElementById("overlay-title");
const overlayCopy = document.getElementById("overlay-copy");
const overlayKicker = document.querySelector(".game-start-card .game-kicker");
const raceResultPanel = document.getElementById("race-result-panel");
const racePodium = document.getElementById("race-podium");
const raceResultSummary = document.getElementById("race-result-summary");
const raceResultRows = document.getElementById("race-result-rows");
const humidityValue = document.getElementById("weather-humidity");
const weatherStatus = document.getElementById("weather-status");
const weatherBar = document.getElementById("weather-bar");
const weatherMeter = document.querySelector(".weather-track");
const tyreName = document.getElementById("tyre-name");
const tyreWearValue = document.getElementById("tyre-wear-value");
const tyreWearBar = document.getElementById("tyre-wear-bar");
const tyreWearMeter = document.querySelector(".tyre-track");
const compoundRuleStatus = document.getElementById("compound-rule-status");
const pitOverlay = document.getElementById("pit-overlay");
const pitSelectPanel = document.getElementById("pit-select-panel");
const pitReflexPanel = document.getElementById("pit-reflex-panel");
const pitServicePanel = document.getElementById("pit-service-panel");
const pitCompoundSelect = document.getElementById("pit-compound");
const pitReflexTrack = document.getElementById("pit-reflex-track");
const pitReflexZone = document.getElementById("pit-reflex-zone");
const pitReflexMarker = document.getElementById("pit-reflex-marker");
const pitResult = document.getElementById("pit-result");
const pitServiceTime = document.getElementById("pit-service-time");
const pitCallButton = document.getElementById("pit-call");
const pitStartButton = document.getElementById("pit-start-service");
const pitServiceMessage = document.getElementById("pit-service-message");
const audioToggleButton = document.getElementById("audio-toggle");
const raceAudio = createRaceAudio(error => {
  console.error("Não foi possível iniciar o áudio da corrida.", error);
  audioToggleButton.disabled = true;
  audioToggleButton.textContent = "ÁUDIO INDISPONÍVEL";
  audioToggleButton.setAttribute("aria-label", "Áudio indisponível neste navegador");
  updateAnnouncement("Áudio indisponível neste navegador.");
});
let playerWasOffTrack = false;
let rainWasStarted = false;

TYRE_COMPOUNDS.forEach(compound => {
  const option = document.createElement("option");
  option.value = compound.id;
  option.textContent = compound.name;
  pitCompoundSelect.append(option);
});

const CAMERA_NAMES = ["CHASE CAM", "TV AÉREA", "T-CAM"];

function addVehicleShadow(group, width, depth, height) {
  const shadow = new THREE.Mesh(vehicleShadowGeometry, vehicleShadowMaterial);
  shadow.name = "vehicle-shadow";
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = height;
  shadow.scale.set(width, depth, 1);
  shadow.renderOrder = 1;
  group.add(shadow);
}

function colorValue(value) {
  return /^#[0-9a-f]{6}$/i.test(value || "") ? value : "#71808a";
}

function prepareVehicleModel(source) {
  const model = new THREE.Group();
  model.add(source);
  model.updateMatrixWorld(true);

  const initialBounds = new THREE.Box3().setFromObject(model);
  const initialSize = initialBounds.getSize(new THREE.Vector3());
  if (!Number.isFinite(initialSize.x + initialSize.y + initialSize.z)
      || Math.max(initialSize.x, initialSize.z) <= 0) {
    throw new Error("O modelo 3D do carro não tem dimensões válidas.");
  }

  if (initialSize.z > initialSize.x) model.rotation.y = -Math.PI / 2;
  model.updateMatrixWorld(true);
  const orientedBounds = new THREE.Box3().setFromObject(model);
  const orientedSize = orientedBounds.getSize(new THREE.Vector3());
  const lengthScale = 12.5 / Math.max(orientedSize.x, orientedSize.z);
  const widthScale = 5.2 / Math.min(orientedSize.x, orientedSize.z);
  model.scale.setScalar(Math.min(lengthScale, widthScale));
  model.updateMatrixWorld(true);

  const scaledBounds = new THREE.Box3().setFromObject(model);
  const center = scaledBounds.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -scaledBounds.min.y - 0.7, -center.z);
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = false;
    object.receiveShadow = false;
  });
  model.updateMatrixWorld(true);
  return model;
}

function applyTeamColors(model, colors) {
  const clonedMaterials = new Map();
  const primaryPattern = /body|paint|livery|chassis|main/i;
  const secondaryPattern = /accent|stripe|trim|highlight|secondary/i;

  model.traverse(object => {
    if (!object.isMesh) return;
    const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
    const teamMaterials = sourceMaterials.map(material => {
      const label = `${object.name} ${material.name}`;
      const teamColor = primaryPattern.test(label)
        ? colors.primary
        : secondaryPattern.test(label)
          ? colors.secondary
          : null;
      if (!teamColor || !material.color) return material;

      const materialKey = `${material.uuid}:${teamColor}`;
      if (!clonedMaterials.has(materialKey)) {
        const teamMaterial = material.clone();
        teamMaterial.color.set(colorValue(teamColor));
        clonedMaterials.set(materialKey, teamMaterial);
      }
      return clonedMaterials.get(materialKey);
    });
    object.material = Array.isArray(object.material) ? teamMaterials : teamMaterials[0];
  });
}

function bindCarParts(model) {
  const parts = { wheels: [], flapPivot: null, tailLightMaterial: null, ownedMaterials: [] };
  const tailLightMaterials = new Map();
  model.traverse(object => {
    if (object.name === "drs-flap") parts.flapPivot = object;
    if (object.name.startsWith("wheel-pivot-")) {
      const wheel = object.getObjectByName("wheel-roll");
      if (wheel) {
        parts.wheels.push({
          steerGroup: object,
          wheel,
          front: object.userData.isFrontWheel
        });
      }
    }
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const tailMaterialIndexes = materials
      .map((material, index) => /tail.?light|rear.?light|brake.?light/i.test(`${object.name} ${material.name}`)
        ? index
        : -1)
      .filter(index => index >= 0);
    tailMaterialIndexes.forEach(index => {
      const originalMaterial = materials[index];
      if (!tailLightMaterials.has(originalMaterial)) {
        const tailLightMaterial = originalMaterial.clone();
        tailLightMaterials.set(originalMaterial, tailLightMaterial);
        parts.ownedMaterials.push(tailLightMaterial);
      }
      materials[index] = tailLightMaterials.get(originalMaterial);
      if (!parts.tailLightMaterial) parts.tailLightMaterial = materials[index];
    });
    if (tailMaterialIndexes.length) {
      object.material = Array.isArray(object.material) ? materials : materials[0];
    }
  });
  return parts;
}

function removeVehicleModels() {
  vehicleModels.forEach(model => {
    scene.remove(model);
    const parts = vehicleParts.get(model);
    if (parts) parts.ownedMaterials.forEach(material => material.dispose());
  });
  vehicleModels.clear();
  vehicleParts.clear();
}

function getSessionDrivers() {
  const state = activeCareer();
  const driversById = new Map(getCareerDrivers(state).map(driver => [driver.id, driver]));
  const gridOrder = careerState && Array.isArray(careerState.gridOrder)
    ? careerState.gridOrder
    : [...driversById.keys()];
  return gridOrder
    .map(id => driversById.get(id))
    .filter(Boolean)
    .map((driver, index) => ({
      ...driver,
      lane: index % 2 === 0 ? -6 : 6,
      progress: -(8 + index * 8.5) / TRACK.length,
      tyre: driver.slot === 0 ? "medium" : "hard",
      totalLaps: sessionLaps,
      performance: getTeamPerformance(state, driver.teamId)
    }));
}

function getTeamColors(driver) {
  const team = Array.isArray(window.EQUIPAS)
    ? window.EQUIPAS.find(entry => entry.slug === driver.teamId)
    : null;
  return {
    primary: team && team.cor ? team.cor : driver.color,
    secondary: team && team.corSecundaria ? team.corSecundaria : "#e9ece9"
  };
}

function createGrid() {
  if (!vehicleModelTemplate) return;
  removeVehicleModels();
  const drivers = getSessionDrivers();
  cars = drivers.map(driver => createCar(driver));
  particleRemainders.clear();
  cars.forEach((car, index) => {
    const driver = drivers[index];
    if (!teamCarPrototypes.has(driver.teamId)) {
      const colors = getTeamColors(driver);
      const prototype = vehicleModelTemplate.clone(true);
      applyTeamColors(prototype, colors);
      teamCarPrototypes.set(driver.teamId, prototype);
    }
    const model = new THREE.Group();
    addVehicleShadow(model, 13, 7, -1.01);
    model.add(teamCarPrototypes.get(driver.teamId).clone(true));
    vehicleParts.set(model, bindCarParts(model));
    model.userData.carId = car.id;
    scene.add(model);
    vehicleModels.set(car.id, model);
    particleRemainders.set(car.id, { sparks: 0, tyres: 0 });
  });
}

function updateCarModels(dt = 0) {
  cars.forEach(car => {
    const model = vehicleModels.get(car.id);
    if (!model) return;
    const parts = vehicleParts.get(model);
    const trackPosition = getTrackPosition(car.x, car.z);
    model.position.set(car.x, trackPosition.center.y + 1.02, car.z);
    model.rotation.y = -car.angle;
    if (parts.flapPivot) parts.flapPivot.rotation.x = car.drsActive ? -0.48 : 0;
    const chargingBlink = !car.ersActive
      && car.ersEnergy < 99.9
      && Math.sin(visualTime * 15) > 0;
    const rainBlink = TRACK.wetness > 0.12 && Math.sin(visualTime * 8 + car.distanceAlong * 0.03) > 0;
    if (parts.tailLightMaterial && parts.tailLightMaterial.emissive) {
      parts.tailLightMaterial.emissiveIntensity = chargingBlink || rainBlink ? 3.4 : 0.28;
    }
    const angularSpeed = car.speed / 0.7;
    parts.wheels.forEach(({ steerGroup, wheel, front }) => {
      if (front) steerGroup.rotation.y = -car.steering * 0.34;
      wheel.rotateZ(-angularSpeed * dt);
    });
  });
}

function createParticleSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(16, 16, 1, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.35, "rgba(255,255,255,.82)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

class ParticlePool {
  constructor(count, material, gravity, drag) {
    this.gravity = gravity;
    this.drag = drag;
    this.cursor = 0;
    this.particles = Array.from({ length: count }, () => ({
      position: new THREE.Vector3(0, -10000, 0),
      velocity: new THREE.Vector3(),
      color: new THREE.Color(),
      life: 0,
      maxLife: 1
    }));
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1800);
    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  emit(position, velocity, color, lifetime) {
    const index = this.cursor;
    this.cursor = (this.cursor + 1) % this.particles.length;
    const particle = this.particles[index];
    particle.position.copy(position);
    particle.velocity.copy(velocity);
    particle.color.set(color);
    particle.life = lifetime;
    particle.maxLife = lifetime;
    this.positions[index * 3] = position.x;
    this.positions[index * 3 + 1] = position.y;
    this.positions[index * 3 + 2] = position.z;
    this.colors[index * 3] = particle.color.r;
    this.colors[index * 3 + 1] = particle.color.g;
    this.colors[index * 3 + 2] = particle.color.b;
  }

  update(deltaTime) {
    this.particles.forEach((particle, index) => {
      if (particle.life <= 0) return;
      particle.life -= deltaTime;
      if (particle.life <= 0) {
        this.positions[index * 3 + 1] = -10000;
        return;
      }

      particle.velocity.y += this.gravity * deltaTime;
      particle.velocity.multiplyScalar(Math.max(0, 1 - this.drag * deltaTime));
      particle.position.addScaledVector(particle.velocity, deltaTime);
      const fade = particle.life / particle.maxLife;
      this.positions[index * 3] = particle.position.x;
      this.positions[index * 3 + 1] = particle.position.y;
      this.positions[index * 3 + 2] = particle.position.z;
      this.colors[index * 3] = particle.color.r * fade;
      this.colors[index * 3 + 1] = particle.color.g * fade;
      this.colors[index * 3 + 2] = particle.color.b * fade;
    });
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }
}

const sparkPool = new ParticlePool(120, new THREE.PointsMaterial({
  color: 0xffffff,
  map: createParticleSprite(),
  size: 4.2,
  vertexColors: true,
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  sizeAttenuation: true
}), -11, 1.1);
const tyreParticlePool = new ParticlePool(180, new THREE.PointsMaterial({
  color: 0xffffff,
  map: createParticleSprite(),
  size: 7,
  vertexColors: true,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  sizeAttenuation: true
}), -0.5, 0.55);
const particleRemainders = new Map();
const rainDropCount = 360;
const rainOffsets = Array.from({ length: rainDropCount }, () => ({
  x: (Math.random() - 0.5) * 90,
  z: (Math.random() - 0.5) * 110,
  y: Math.random() * 38
}));
const rainPositions = new Float32Array(rainDropCount * 6);
const rainGeometry = new THREE.BufferGeometry();
rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
const rainMaterial = new THREE.LineBasicMaterial({
  color: 0xc6e8f4,
  transparent: true,
  opacity: 0,
  depthWrite: false
});
const rainField = new THREE.LineSegments(rainGeometry, rainMaterial);
rainField.frustumCulled = false;
scene.add(rainField);

function updateVehicleParticles(deltaTime) {
  if (!raceRunning) return;

  cars.forEach(car => {
    const model = vehicleModels.get(car.id);
    const remainder = particleRemainders.get(car.id);
    if (!model || !remainder || car.speed < 8) return;

    const forward = new THREE.Vector3(Math.cos(car.angle), 0, Math.sin(car.angle));
    const side = new THREE.Vector3(-forward.z, 0, forward.x);
    const rear = model.position.clone().addScaledVector(forward, -3.4);
    const sparkRate = car.sparkIntensity * 26;
    remainder.sparks += sparkRate * deltaTime;

    while (remainder.sparks >= 1) {
      const position = rear.clone()
        .addScaledVector(side, (Math.random() - 0.5) * 2.8);
      position.y -= 0.58;
      const velocity = forward.clone().multiplyScalar(-(4 + Math.random() * 9));
      velocity.y = 1.6 + Math.random() * 4.4;
      velocity.addScaledVector(side, (Math.random() - 0.5) * 2);
      sparkPool.emit(position, velocity, Math.random() > 0.45 ? "#ffb238" : "#ff5a28", 0.24 + Math.random() * 0.28);
      remainder.sparks -= 1;
    }

    const smokeRate = car.smokeIntensity * 13;
    const sprayRate = car.sprayIntensity * 20;
    remainder.tyres += (smokeRate + sprayRate) * deltaTime;
    while (remainder.tyres >= 1) {
      const isSpray = Math.random() < sprayRate / Math.max(0.01, smokeRate + sprayRate);
      const wheelSide = Math.random() > 0.5 ? 1 : -1;
      const position = rear.clone().addScaledVector(side, wheelSide * 1.6);
      position.y -= 0.25;
      const velocity = forward.clone().multiplyScalar(-(1.5 + car.speed * 0.1));
      velocity.y = isSpray ? 0.9 + Math.random() * 1.8 : 0.25 + Math.random();
      velocity.addScaledVector(side, (Math.random() - 0.5) * 1.5);
      tyreParticlePool.emit(
        position,
        velocity,
        isSpray ? "#b9e8f4" : "#a8adaf",
        isSpray ? 0.45 + Math.random() * 0.35 : 0.6 + Math.random() * 0.5
      );
      remainder.tyres -= 1;
    }
  });
}

function makeWindLines() {
  const lines = [];
  for (let index = 0; index < 3; index += 1) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(6), 3));
    const material = new THREE.LineBasicMaterial({
      color: 0xb9f9e1,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const line = new THREE.Line(geometry, material);
    line.visible = false;
    scene.add(line);
    lines.push(line);
  }
  return lines;
}

const windLines = makeWindLines();

function updateRainField(deltaTime) {
  const player = cars.find(car => car.player);
  const playerModel = player && vehicleModels.get(player.id);
  const center = playerModel ? playerModel.position : camera.position;
  const humidity = weatherState.humidity;
  if (humidity <= 12) {
    rainField.visible = false;
    return;
  }
  rainMaterial.opacity = THREE.MathUtils.clamp((humidity - 12) / 75, 0, 0.58);
  rainField.visible = true;

  rainOffsets.forEach((offset, index) => {
    offset.y -= deltaTime * 74;
    if (offset.y < -2) offset.y = 34 + Math.random() * 10;
    const position = index * 6;
    rainPositions[position] = center.x + offset.x;
    rainPositions[position + 1] = center.y + offset.y + 24;
    rainPositions[position + 2] = center.z + offset.z;
    rainPositions[position + 3] = center.x + offset.x - 0.3;
    rainPositions[position + 4] = center.y + offset.y + 21.5;
    rainPositions[position + 5] = center.z + offset.z + 0.7;
  });
  rainGeometry.attributes.position.needsUpdate = true;
}

function updateWindLines() {
  const player = cars.find(car => car.player);
  const target = player && cars.find(car => car.id === player.slipstreamTarget);
  const strength = player ? player.slipstreamStrength : 0;

  if (!player || !target || strength < 0.08) {
    windLines.forEach(line => { line.visible = false; });
    return;
  }

  const playerModel = vehicleModels.get(player.id);
  const targetModel = vehicleModels.get(target.id);
  const direction = new THREE.Vector3(
    target.x - player.x,
    0,
    target.z - player.z
  ).normalize();
  const side = new THREE.Vector3(-direction.z, 0, direction.x);

  windLines.forEach((line, index) => {
    const lateral = (index - 1) * 2.1;
    const start = playerModel.position.clone()
      .addScaledVector(direction, 13)
      .addScaledVector(side, lateral);
    const end = targetModel.position.clone()
      .addScaledVector(direction, -18)
      .addScaledVector(side, lateral * 1.5);
    const attribute = line.geometry.getAttribute("position");
    attribute.setXYZ(0, start.x, start.y + 1.6, start.z);
    attribute.setXYZ(1, end.x, end.y + 1.6, end.z);
    attribute.needsUpdate = true;
    line.geometry.computeBoundingSphere();
    line.material.opacity = 0.18 + strength * 0.62;
    line.visible = true;
  });
}

function resizeRenderer() {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

if ("ResizeObserver" in window) {
  new ResizeObserver(resizeRenderer).observe(canvas);
} else {
  window.addEventListener("resize", resizeRenderer);
}
resizeRenderer();

function cycleCamera() {
  cameraMode = (cameraMode + 1) % CAMERA_NAMES.length;
  cameraLabel.textContent = CAMERA_NAMES[cameraMode];
  cameraButton.setAttribute("aria-label", `Câmara ${CAMERA_NAMES[cameraMode]}. Alternar com C`);
}

function updateCamera(deltaTime) {
  const player = cars.find(car => car.player);
  const model = player && vehicleModels.get(player.id);
  if (!player || !model) return;

  const position = model.position;
  const forward = new THREE.Vector3(Math.cos(player.angle), 0, Math.sin(player.angle));
  const lookAhead = position.clone().addScaledVector(forward, 12);
  lookAhead.y += 1.8;

  if (cameraMode === 0) {
    desiredCameraPosition.copy(position)
      .addScaledVector(forward, -8.5);
    desiredCameraPosition.y += 3;
    desiredCameraTarget.copy(lookAhead);
    camera.fov = THREE.MathUtils.damp(
      camera.fov,
      64 + Math.min(player.speed * 0.055, 12) + (player.drsActive || player.ersActive ? 9 : 0),
      3.8,
      deltaTime
    );
  } else if (cameraMode === 1) {
    desiredCameraPosition.set(position.x + 22, position.y + 255, position.z + 24);
    desiredCameraTarget.copy(position);
    desiredCameraTarget.y += 2;
    camera.fov = THREE.MathUtils.damp(camera.fov, 48, 3.8, deltaTime);
  } else {
    desiredCameraPosition.copy(position).addScaledVector(forward, 1.5);
    desiredCameraPosition.y += 5.2;
    desiredCameraTarget.copy(position).addScaledVector(forward, 110);
    desiredCameraTarget.y += 5.2;
    camera.fov = THREE.MathUtils.damp(camera.fov, 74, 3.8, deltaTime);
  }

  cameraPosition.lerp(desiredCameraPosition, 1 - Math.exp(-deltaTime * 4));
  cameraTarget.lerp(desiredCameraTarget, 1 - Math.exp(-deltaTime * 5));
  camera.position.copy(cameraPosition);
  camera.lookAt(cameraTarget);
  camera.updateProjectionMatrix();
}

function formatClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.000";
  const minutes = Math.floor(seconds / 60);
  const wholeSeconds = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);
  return `${String(minutes).padStart(2, "0")}:${String(wholeSeconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
}

function setCareerStatus(message, kind = "") {
  careerSaveStatus.textContent = message;
  careerSaveStatus.classList.toggle("is-error", kind === "error");
  careerSaveStatus.classList.toggle("is-success", kind === "success");
}

function persistCareer(message = "Progresso guardado automaticamente.") {
  if (!careerState) return true;
  try {
    saveCareer(careerState);
    setCareerStatus(message, "success");
    return true;
  } catch (error) {
    setCareerStatus(error.message, "error");
    updateAnnouncement(error.message);
    return false;
  }
}

function appendStandingRow(container, position, name, points, extra, isPlayer) {
  const row = document.createElement("li");
  row.className = `career-standing-row${isPlayer ? " is-player" : ""}`;
  const rank = document.createElement("span");
  rank.className = "career-standing-position";
  rank.textContent = String(position).padStart(2, "0");
  const label = document.createElement("span");
  label.className = "career-standing-name";
  label.textContent = name;
  if (extra) {
    const sublabel = document.createElement("small");
    sublabel.className = "career-calendar-location";
    sublabel.textContent = extra;
    label.append(sublabel);
  }
  const total = document.createElement("span");
  total.className = "career-standing-points";
  total.textContent = `${points} PTS`;
  row.append(rank, label, total);
  container.append(row);
}

function renderCareerHub() {
  const hasCareer = Boolean(careerState);
  aiDifficultySelect.disabled = !gameLayout.hidden;
  careerCreatePanel.hidden = hasCareer;
  careerDashboard.hidden = !hasCareer;
  careerExportButton.disabled = !hasCareer;
  if (!hasCareer) {
    setCareerStatus(careerLoadError || "A carreira guarda-se automaticamente.", careerLoadError ? "error" : "");
    careerTeamSelect.value = "ferrari";
    return;
  }

  const team = CAREER_TEAMS.find(entry => entry.id === careerState.teamId);
  const circuit = careerCircuit(careerState);
  const playerStanding = careerState.driverStandings.find(entry => entry.id === "player");
  const playerRank = getSortedStandings(careerState, "drivers").findIndex(entry => entry.id === "player") + 1;
  careerSeasonLabel.textContent = `TEMPORADA ${careerState.season} · ETAPA ${careerState.round + 1} / 23`;
  careerEventTitle.textContent = circuit.name;
  careerEventLocation.textContent = circuit.location;
  careerEventFormat.textContent = circuit.sprint ? "FIM DE SEMANA SPRINT" : "FIM DE SEMANA";
  careerEventFormat.classList.toggle("is-sprint", circuit.sprint);
  careerObjective.textContent = `OBJETIVO DA EQUIPA · ${careerState.objective.text}`;
  careerTeamName.textContent = team.name;
  careerTeamName.style.borderColor = team.color;
  careerTeamName.style.color = team.color;
  careerDriverDisplay.textContent = `${careerState.driver.name} · ${careerState.driver.acronym}`;
  careerReputation.textContent = `${careerState.reputation} / 100`;
  careerPrestige.textContent = `${careerState.prestige} / 100`;
  careerResearch.textContent = `${careerState.researchPoints} RP`;
  careerUpgradeAccess.textContent = careerState.reputation >= 60
    ? "Pedidos prioritários desbloqueados"
    : `${60 - careerState.reputation} de reputação para desbloquear`;
  careerHotlapButton.hidden = careerState.stage !== "qualifying";
  careerSimQualifyingButton.hidden = careerState.stage !== "qualifying";
  careerSprintButton.hidden = careerState.stage !== "sprint";
  careerMainRaceButton.hidden = careerState.stage !== "race";
  careerSeasonComplete.hidden = careerState.stage !== "seasonComplete";
  careerNewSeasonButton.hidden = false;
  careerNewSeasonButton.textContent = careerState.contractOffers.length
    ? "RECUSAR OFERTAS · MANTER EQUIPA"
    : "INICIAR NOVA TEMPORADA";
  const lastSession = careerState.lastSessionResult;
  careerLastResult.textContent = lastSession && lastSession.type === "qualifying"
    ? `Qualificação: P${lastSession.position} · ${formatClock(lastSession.time)}.`
    : lastSession && lastSession.type === "sprint"
      ? `Sprint concluída em P${lastSession.position} · ${lastSession.points} pontos.`
      : lastSession && lastSession.type === "race"
        ? `Última corrida: P${lastSession.playerPosition} · ${lastSession.playerPoints} pontos · ${lastSession.objectiveMet ? "objetivo cumprido" : "objetivo falhado"}${lastSession.crashIncident ? " · incidente" : ""}.`
        : playerStanding
          ? `Campeonato: P${playerRank} · ${playerStanding.points} pontos.`
          : "";

  if (careerState.seasonComplete) {
    const playerTeamRank = getSortedStandings(careerState, "constructors")
      .findIndex(entry => entry.id === careerState.teamId) + 1;
    const playerPoints = playerStanding ? playerStanding.points : 0;
    careerSeasonSummary.textContent = `Terminaste P${playerRank} com ${playerPoints} pontos. A equipa ficou P${playerTeamRank}.`;
  }

  careerCalendar.replaceChildren();
  CIRCUITS.forEach((entry, index) => {
    const row = document.createElement("li");
    if (index === careerState.round && !careerState.seasonComplete) row.classList.add("is-current");
    const round = document.createElement("span");
    round.className = "career-calendar-round";
    round.textContent = String(index + 1).padStart(2, "0");
    const details = document.createElement("span");
    details.className = "career-calendar-name";
    details.textContent = entry.name;
    const location = document.createElement("small");
    location.className = "career-calendar-location";
    location.textContent = entry.location;
    details.append(location);
    if (entry.sprint) {
      const sprintTag = document.createElement("small");
      sprintTag.className = "career-calendar-format";
      sprintTag.textContent = "SPRINT";
      details.append(sprintTag);
    }
    const points = document.createElement("span");
    points.className = "career-calendar-points";
    const result = careerState.calendarResults.find(item => item.round === index + 1);
    points.textContent = result ? `P${result.playerPosition}` : "—";
    row.append(round, details, points);
    careerCalendar.append(row);
  });

  careerDriverStandings.replaceChildren();
  getSortedStandings(careerState, "drivers").forEach((entry, index) => {
    const teamName = CAREER_TEAMS.find(item => item.id === entry.teamId)?.name || "";
    appendStandingRow(careerDriverStandings, index + 1, entry.name, entry.points, teamName, entry.id === "player");
  });
  careerTeamStandings.replaceChildren();
  getSortedStandings(careerState, "constructors").forEach((entry, index) => {
    appendStandingRow(careerTeamStandings, index + 1, entry.name, entry.points, "", entry.id === careerState.teamId);
  });

  careerUpgradeList.replaceChildren();
  DEPARTMENTS.forEach(department => {
    const level = careerState.upgrades[department.id];
    const cost = level + 2;
    const row = document.createElement("div");
    row.className = "career-upgrade-row";
    const description = document.createElement("span");
    description.className = "career-upgrade-name";
    description.textContent = department.name;
    const impact = document.createElement("small");
    impact.className = "career-upgrade-impact";
    impact.textContent = department.impact;
    description.append(impact);
    const levelText = document.createElement("span");
    levelText.className = "career-upgrade-level";
    levelText.textContent = `NÍVEL ${level}`;
    const request = document.createElement("button");
    request.type = "button";
    request.className = "game-secondary-button";
    request.textContent = level >= 10 ? "MÁXIMO" : `PEDIR · ${cost} RP`;
    request.disabled = level >= 10
      || careerState.reputation < 60
      || careerState.researchPoints < cost
      || !gameLayout.hidden;
    request.addEventListener("click", () => {
      try {
        const upgrade = requestUpgrade(careerState, department.id);
        persistCareer(`${department.name} melhorada para nível ${upgrade.level}.`);
        renderCareerHub();
      } catch (error) {
        setCareerStatus(error.message, "error");
      }
    });
    row.append(description, levelText, request);
    careerUpgradeList.append(row);
  });

  careerContractOffers.replaceChildren();
  careerState.contractOffers.forEach(teamId => {
    const offer = CAREER_TEAMS.find(entry => entry.id === teamId);
    if (!offer) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "game-secondary-button";
    button.textContent = `ASSINAR · ${offer.name}`;
    button.addEventListener("click", () => beginNewSeason(teamId));
    careerContractOffers.append(button);
  });
  if (careerState.stage === "seasonComplete") {
    setCareerStatus("Temporada concluída. Escolhe um contrato ou inicia uma nova época.", "success");
  } else if (!careerLoadError) {
    setCareerStatus("Progresso guardado automaticamente.", "success");
  }
}

function showCareerHub() {
  gameLayout.hidden = true;
  renderCareerHub();
}

function returnToCareerHub() {
  careerSessionCompleted = false;
  overlay.hidden = true;
  gameLayout.hidden = true;
  raceResultPanel.hidden = true;
  renderCareerHub();
  document.getElementById("career-hub").scrollIntoView({ behavior: "smooth", block: "start" });
}

function getRaceOrder() {
  return [...cars].sort((first, second) => {
    const firstScore = first.lapsCompleted + first.progress + first.gridOffset;
    const secondScore = second.lapsCompleted + second.progress + second.gridOffset;
    return secondScore - firstScore;
  });
}

function createStandings() {
  const order = getRaceOrder();
  const leaderDistance = order.length
    ? (order[0].lapsCompleted + order[0].progress + order[0].gridOffset) * TRACK.length
    : 0;
  standings.replaceChildren();
  order.forEach((car, index) => {
    const row = document.createElement("li");
    row.className = `game-standing${car.player ? " is-player" : ""}`;
    const position = document.createElement("span");
    position.className = "game-standing-position";
    position.textContent = String(index + 1).padStart(2, "0");
    const color = document.createElement("span");
    color.className = "game-standing-color";
    color.style.setProperty("--driver-color", colorValue(car.color));
    const driver = document.createElement("span");
    driver.className = "game-standing-info";
    const name = document.createElement("strong");
    name.className = "game-standing-name";
    name.textContent = car.name;
    const team = document.createElement("small");
    team.className = "game-standing-team";
    team.textContent = car.team;
    driver.append(name, team);
    const gap = document.createElement("span");
    gap.className = "game-standing-gap";
    const distance = (car.lapsCompleted + car.progress + car.gridOffset) * TRACK.length;
    gap.textContent = index === 0 ? "LÍDER" : `+${Math.max(1, Math.round(leaderDistance - distance))}m`;
    row.append(position, color, driver, gap);
    standings.append(row);
  });
}

function renderRaceResults(sessionOutcome = null) {
  const careerResult = sessionOutcome && sessionOutcome.result;
  const fastestLapId = sessionOutcome && sessionOutcome.fastestLapId;
  const order = getRaceOrder();
  const playerPosition = order.findIndex(car => car.player) + 1;
  const raceEligible = sessionType !== "race"
    || (careerResult
      ? careerResult.raceEligible
      : satisfiesCompoundRule(peakRaceHumidity >= 68, dryCompoundsUsed.size));
  racePodium.replaceChildren();
  order.slice(0, 3).forEach((car, index) => {
    const place = document.createElement("div");
    place.className = "game-podium-place";
    const rank = document.createElement("strong");
    rank.textContent = ["1.º LUGAR", "2.º LUGAR", "3.º LUGAR"][index];
    const name = document.createElement("span");
    name.textContent = car.name;
    const team = document.createElement("small");
    team.textContent = car.team;
    place.append(rank, name, team);
    racePodium.append(place);
  });

  raceResultRows.replaceChildren();
  order.forEach((car, index) => {
    const row = document.createElement("tr");
    if (car.player) row.classList.add("is-player");
    const rank = document.createElement("td");
    rank.textContent = String(index + 1).padStart(2, "0");
    const driverCell = document.createElement("td");
    const name = document.createElement("span");
    name.className = "game-result-driver";
    name.textContent = car.name;
    const team = document.createElement("span");
    team.className = "game-result-team";
    team.textContent = car.team;
    driverCell.append(name, team);
    const pointsCell = document.createElement("td");
    let points = getSessionPoints(sessionType, index + 1, car.id === fastestLapId);
    if (sessionType === "race" && car.player && !raceEligible) points = 0;
    pointsCell.textContent = String(points);
    row.append(rank, driverCell, pointsCell);
    raceResultRows.append(row);
  });

  const player = order.find(car => car.player);
  const playerPoints = player
    ? (sessionType === "race" && !raceEligible
      ? 0
      : getSessionPoints(sessionType, playerPosition, player.id === fastestLapId))
    : 0;
  const eligibilityNote = sessionType === "race" && !raceEligible
    ? " · sem pontos: faltou usar dois compostos diferentes em piso seco"
    : "";
  const reputationNote = careerResult && Number.isFinite(careerResult.reputationDelta)
    ? ` · reputação ${careerResult.reputationDelta >= 0 ? "+" : ""}${careerResult.reputationDelta} (${careerState.reputation}/100)`
    : "";
  raceResultSummary.textContent = `P${playerPosition} · ${playerPoints} ${playerPoints === 1 ? "ponto" : "pontos"}${eligibilityNote}${reputationNote}`;
  raceResultPanel.hidden = false;
  overlayCopy.hidden = true;
  startButton.textContent = careerSessionCompleted
    ? "VOLTAR À GARAGEM · PRÓXIMA SESSÃO"
    : "VOLTAR À GRELHA";
}

function updateAnnouncement(message) {
  if (message === lastAnnouncement) return;
  lastAnnouncement = message;
  announcement.textContent = message;
}

function updateCircuitHeader() {
  circuitName.textContent = selectedCircuit.name;
  const weekendType = selectedCircuit.sprint ? " · FIM DE SEMANA SPRINT" : "";
  const sessionName = sessionType === "qualifying"
    ? "QUALIFICAÇÃO"
    : sessionType === "sprint"
      ? "CORRIDA SPRINT"
      : "CORRIDA PRINCIPAL";
  weekendLabel.textContent = `${sessionName} · ${sessionLaps} ${sessionLaps === 1 ? "VOLTA" : "VOLTAS"} · 21 RIVAIS${weekendType}`;
  overlayKicker.textContent = weekendLabel.textContent;
  circuitSelect.value = selectedCircuit.id;
}

function setStartLights(litCount) {
  const count = Math.max(0, Math.min(5, Math.floor(litCount)));
  if (startSequence.active) raceState.textContent = `PARTIDA · ${count}/5`;
  else if (raceRunning && !raceFinished) raceState.textContent = "CORRIDA EM CURSO";
  setStartLightState(count);
}

async function changeCircuit() {
  if (careerState || raceRunning || preparingSession || pitStop.phase !== "idle") {
    circuitSelect.value = selectedCircuit.id;
    return;
  }
  selectedCircuit = CIRCUITS.find(circuit => circuit.id === circuitSelect.value) || CIRCUITS[0];
  preparingSession = true;
  circuitSelect.disabled = true;
  raceState.textContent = "A CARREGAR TRAÇADO";
  try {
    let anchors = null;
    try {
      anchors = await loadCircuitAnchors(selectedCircuit);
    } catch (error) {
      console.warn(`Não foi possível carregar o traçado real de ${selectedCircuit.name}; será usado o circuito alternativo.`, error);
    }
    configureCircuit(selectedCircuit, anchors);
    buildTrackScene(scene);
    sunlight.shadow.needsUpdate = true;
    lastPitLap = -1;
    updateCircuitHeader();
    resetRace();
  } catch (error) {
    raceState.textContent = "ERRO AO CARREGAR CIRCUITO";
    updateAnnouncement(error.message);
    console.error("Não foi possível preparar o circuito selecionado.", error);
  } finally {
    circuitSelect.disabled = false;
    preparingSession = false;
  }
}

function openPitStop() {
  const player = cars.find(car => car.player);
  if (!player || sessionType === "qualifying" || !raceRunning || pitStop.phase !== "idle"
      || player.pitState !== "box" || !player.pitStopRequested
      || player.lapsCompleted === lastPitLap) return;
  player.pitStopRequested = false;
  lastPitLap = player.lapsCompleted;
  pitStop = {
    phase: "select",
    target: 0.5,
    remaining: 0,
    selectedTyre: player.tyre,
    resumeAfterStop: true
  };
  raceRunning = false;
  pitOverlay.hidden = false;
  pitSelectPanel.hidden = false;
  pitReflexPanel.hidden = true;
  pitServicePanel.hidden = true;
  pitCompoundSelect.value = player.tyre;
  pitCompoundSelect.disabled = false;
  pitStartButton.disabled = false;
  document.getElementById("pit-title").textContent = "Paragem nas boxes";
  document.getElementById("pit-copy").textContent = "Escolhe o composto para a próxima parte da corrida.";
  raceAudio.playRadio();
  updateAnnouncement("Rádio: chamada às boxes. Escolhe um composto e prepara a troca.");
}

function requestPitStop() {
  const player = cars.find(car => car.player);
  if (!player || sessionType === "qualifying" || !raceRunning || pitStop.phase !== "idle"
      || player.finished || player.pitState !== "track"
      || player.pitRequested || player.lapsCompleted === lastPitLap) return;
  player.pitRequested = true;
  updateAnnouncement("Paragem pedida. Entra na abertura assinalada antes da última curva.");
}

function startPitReflex() {
  const player = cars.find(car => car.player);
  if (!player || pitStop.phase !== "select") return;
  pitStop.selectedTyre = pitCompoundSelect.value;
  pitStop.target = 0.2 + Math.random() * 0.6;
  pitStop.phase = "reflex";
  pitSelectPanel.hidden = true;
  pitReflexPanel.hidden = false;
  pitServicePanel.hidden = true;
  document.getElementById("pit-title").textContent = "Teste de reflexos";
  document.getElementById("pit-copy").textContent = "Pára o marcador dentro da zona verde.";
  pitReflexZone.style.left = `${pitStop.target * 100 - 6.5}%`;
  pitReflexMarker.style.animation = "none";
  void pitReflexMarker.offsetWidth;
  pitReflexMarker.style.animation = "";
  pitResult.textContent = "Tempo de paragem: --";
}

function finishPitReflex() {
  if (pitStop.phase !== "reflex") return;
  const trackBounds = pitReflexTrack.getBoundingClientRect();
  const markerBounds = pitReflexMarker.getBoundingClientRect();
  const markerPosition = (markerBounds.left + markerBounds.width / 2 - trackBounds.left) / trackBounds.width;
  const error = Math.min(1, Math.abs(markerPosition - pitStop.target) / 0.45);
  const stopTime = calculatePitStopTime(error);
  pitStop.phase = "service";
  pitStop.remaining = stopTime;
  pitReflexPanel.hidden = true;
  pitServicePanel.hidden = false;
  pitServiceMessage.textContent = `Troca para ${getTyreCompound(pitStop.selectedTyre).name}.`;
  pitServiceTime.textContent = `${stopTime.toFixed(1)} s`;
  document.getElementById("pit-title").textContent = "Paragem em curso";
  document.getElementById("pit-copy").textContent = "A corrida continua enquanto a equipa trabalha.";
  raceAudio.playPitGun();
  raceRunning = pitStop.resumeAfterStop;
  updateAnnouncement(`Paragem prevista: ${stopTime.toFixed(1)} s.`);
}

function updateHud() {
  const player = cars.find(car => car.player);
  if (!player) return;

  const rank = getRaceOrder().findIndex(car => car.player) + 1;
  const speedKmh = Math.round(player.speed * 3.6);
  const lapNumber = Math.min(sessionLaps, player.lapsCompleted + 1);
  const lapElapsed = player.hasStarted ? Math.max(0, elapsed - player.lapStartedAt) : 0;
  const humidity = Math.round(weatherState.humidity);
  const compound = getTyreCompound(player.tyre);
  speedValue.textContent = String(speedKmh);
  speedBar.style.width = `${Math.min(100, speedKmh / 360 * 100)}%`;
  positionValue.textContent = `P${rank} / ${cars.length}`;
  lapValue.textContent = String(lapNumber).padStart(2, "0");
  lapFraction.textContent = `${String(lapNumber).padStart(2, "0")} / ${String(sessionLaps).padStart(2, "0")}`;
  raceClock.textContent = formatClock(elapsed);
  lapClock.textContent = formatClock(lapElapsed);
  bestLap.textContent = player.bestLap === null ? "--:--.---" : formatClock(player.bestLap);
  const inDrsZone = isInDrsZone(player.progress);
  drsStatus.textContent = player.drsActive
    ? "ATIVADO"
    : inDrsZone && weatherState.humidity >= 20
      ? "INIBIDO · PISTA MOLHADA"
      : inDrsZone && player.gapToCarAhead >= 1
        ? "DISTÂNCIA SUPERIOR A 1 s"
        : player.drsAvailable
          ? "ZONA · ESPAÇO"
          : "FORA DA ZONA";
  drsStatus.classList.toggle("is-active", player.drsActive);
  ersStatus.textContent = `${Math.round(player.ersEnergy)}%${player.ersActive ? " · BOOST" : ""}`;
  ersBar.style.width = `${player.ersEnergy}%`;
  energyMeter.setAttribute("aria-valuenow", String(Math.round(player.ersEnergy)));
  humidityValue.textContent = `${humidity}%`;
  weatherBar.style.width = `${humidity}%`;
  weatherMeter.setAttribute("aria-valuenow", String(humidity));
  weatherStatus.textContent = humidity >= 68
    ? "CHUVA"
    : humidity >= 28
      ? "PISTA HÚMIDA"
      : "TEMPO SECO";
  weatherStatus.classList.toggle("is-active", humidity >= 28);
  tyreName.textContent = compound.name;
  tyreName.style.color = compound.color;
  tyreWearValue.textContent = `${Math.round(player.tyreWear)}%`;
  tyreWearBar.style.width = `${player.tyreWear}%`;
  tyreWearMeter.setAttribute("aria-valuenow", String(Math.round(player.tyreWear)));
  compoundRuleStatus.hidden = sessionType !== "race";
  if (sessionType === "race") {
    compoundRuleStatus.textContent = peakRaceHumidity >= 68
      ? "REGRA DE PNEUS DISPENSADA · CORRIDA MOLHADA"
      : `REGRA 2 COMPOSTOS · ${Math.min(2, dryCompoundsUsed.size)} / 2`;
  }
  pitCallButton.disabled = !raceRunning
    || sessionType === "qualifying"
    || pitStop.phase !== "idle"
    || player.finished
    || player.pitState !== "track"
    || player.pitRequested
    || player.lapsCompleted === lastPitLap;
  pitCallButton.textContent = player.pitRequested
    ? "ENTRADA PEDIDA · B"
    : "PEDIR PARAGEM · B";
  circuitSelect.disabled = Boolean(careerState) || raceRunning || pitStop.phase !== "idle";
  const traction = player.offTrack
    ? "FORA DA PISTA"
    : player.slipstreamStrength > 0.15
      ? "VÁCUO ATIVO"
      : player.dirtyAir > 0.3
        ? "AR SUJO"
        : player.pitLane
          ? "PIT LANE"
          : "PISTA LIVRE";
  tractionState.textContent = traction;
  tractionState.classList.toggle("is-active", player.slipstreamStrength > 0.15);
  raceState.textContent = raceFinished
    ? "CORRIDA CONCLUÍDA"
    : startSequence.active
      ? raceRunning
        ? `PARTIDA · ${startSequence.litCount}/5`
        : "PARTIDA EM PAUSA"
      : raceRunning
        ? "CORRIDA EM CURSO"
        : elapsed > 0
          ? "CORRIDA EM PAUSA"
          : "PRONTO PARA ARRANCAR";
  createStandings();

  if (player.crashIncident) updateAnnouncement("Rádio: acidente registado. A reputação será afetada no fim de semana.");
  else if (player.mechanicalFault) updateAnnouncement("Rádio: falha mecânica. Potência reduzida até ao fim da sessão.");
  else if (player.pitSpeedViolation) updateAnnouncement(`Aviso: limite de ${TRACK.pitSpeedLimit} km/h excedido na pit lane.`);
  else if (player.pitRequested) updateAnnouncement("Paragem pedida: segue até à abertura iluminada antes da última curva.");
  else if (player.pitState === "entry") updateAnnouncement("Entrada nas boxes: segue as setas luminosas.");
  else if (player.pitState === "lane" || player.pitState === "laneExit") {
    updateAnnouncement(`Pit lane · limite automático de ${TRACK.pitSpeedLimit} km/h.`);
  }
  else if (player.pitState === "box") updateAnnouncement("Carro parado na box. Escolhe o composto e inicia o serviço.");
  else if (player.offTrack) updateAnnouncement("Aviso: corte de pista detetado. Regressa ao asfalto.");
  else if (player.slipstreamStrength > 0.15) updateAnnouncement("Vácuo ativo: aproveita a aspiração do carro da frente.");
  else if (weatherState.forecast && !weatherState.rainStarted) updateAnnouncement("Rádio: chuva prevista em 2 voltas.");
  else if (humidity >= 68 && player.tyre !== "intermediate" && player.tyre !== "wet") {
    updateAnnouncement("Rádio: chuva forte. Pede pneus intermédios ou de chuva extrema.");
  } else if (weatherState.rainStarted && humidity < 68) {
    updateAnnouncement("Rádio: chuva a chegar. A humidade está a subir.");
  } else if (inDrsZone && weatherState.humidity >= 20) updateAnnouncement("Rádio: DRS inibido devido à humidade da pista.");
  else if (player.drsAvailable && !player.drsActive) updateAnnouncement("Zona DRS: estás a menos de 1,0 s. Mantém Espaço para abrir a asa.");
  else if (player.tyreWear >= 70) updateAnnouncement("Rádio: desgaste acima de 70%. A aderência em curva está a diminuir.");
  else if (player.ersActive) updateAnnouncement("ERS ativo: energia extra em utilização.");
  else if (raceRunning && startSequence.active) updateAnnouncement("Partida: acelera para subir as RPM.");
  else updateAnnouncement(raceRunning ? "Mantém o ritmo e gere a energia até à meta." : "Carrega em Iniciar Corrida quando estiveres pronto.");
  updateRaceAudio();
}

function updateRaceAudio() {
  const player = cars.find(car => car.player);
  if (!player) return;
  const controls = readPlayerControls();
  raceAudio.update({
    rpm: player.rpm,
    throttle: controls.throttle,
    speed: player.speed,
    drs: player.drsActive,
    ers: player.ersActive,
    wetness: weatherState.humidity / 100,
    offTrack: player.offTrack,
    running: raceRunning && pitStop.phase !== "service"
  });
}

function readPlayerControls() {
  const left = pressedKeys.has("ArrowLeft") || pressedKeys.has("KeyA");
  const right = pressedKeys.has("ArrowRight") || pressedKeys.has("KeyD");
  return {
    throttle: pressedKeys.has("ArrowUp") || pressedKeys.has("KeyW"),
    brake: pressedKeys.has("ArrowDown") || pressedKeys.has("KeyS"),
    steer: Number(right) - Number(left),
    drs: pressedKeys.has("Space"),
    ers: pressedKeys.has("ShiftLeft") || pressedKeys.has("ShiftRight")
  };
}

async function configureCurrentCareerCircuit() {
  selectedCircuit = careerCircuit(careerState);
  let anchors = null;
  try {
    anchors = await loadCircuitAnchors(selectedCircuit);
  } catch (error) {
    console.warn(`Não foi possível carregar o traçado real de ${selectedCircuit.name}; será usado o circuito alternativo.`, error);
  }
  configureCircuit(selectedCircuit, anchors);
  buildTrackScene(scene);
  sunlight.shadow.needsUpdate = true;
  updateCircuitHeader();
}

async function beginCareerSession(type) {
  if (!careerState || raceRunning || preparingSession || pitStop.phase !== "idle") return;
  if (!vehicleModelTemplate) {
    setCareerStatus("O modelo 3D do carro ainda não está disponível.", "error");
    return;
  }
  const expectedType = {
    qualifying: "qualifying",
    sprint: "sprint",
    race: "race"
  }[type];
  if (!expectedType || careerState.stage !== expectedType) return;

  preparingSession = true;
  startButton.disabled = true;
  gameLayout.hidden = false;
  aiDifficultySelect.disabled = true;
  raceState.textContent = "A PREPARAR CIRCUITO";
  try {
    sessionType = type;
    sessionLaps = type === "qualifying" ? 1 : type === "sprint" ? 2 : 6;
    careerSessionCompleted = false;
    await configureCurrentCareerCircuit();
    updateCircuitHeader();
    resetRace();
    renderCareerHub();
    overlay.hidden = false;
    overlayKicker.textContent = weekendLabel.textContent;
    overlayTitle.textContent = type === "qualifying"
      ? "Uma volta para definir a grelha."
      : type === "sprint"
        ? "Disputa os pontos da Sprint."
        : "A corrida principal começa agora.";
    overlayCopy.textContent = type === "qualifying"
      ? "Completa uma volta lançada. A simulação dos restantes tempos define a grelha de 22 carros."
      : type === "sprint"
        ? "Duas voltas, sem paragem obrigatória. Os oito primeiros pontuam e definem a grelha da corrida principal."
        : "Se a pista estiver seca, usa pelo menos dois compostos diferentes para manteres a pontuação.";
    startButton.textContent = type === "qualifying"
      ? "INICIAR QUALIFICAÇÃO"
      : type === "sprint"
        ? "INICIAR SPRINT"
        : "INICIAR CORRIDA";
    canvas.focus({ preventScroll: true });
    gameLayout.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    gameLayout.hidden = true;
    renderCareerHub();
    setCareerStatus(error.message, "error");
    updateAnnouncement(error.message);
  } finally {
    startButton.disabled = false;
    preparingSession = false;
  }
}

function simulateCareerQualifying() {
  if (!careerState || careerState.stage !== "qualifying") return;
  const circuit = careerCircuit(careerState);
  const results = simulateQualifying(careerState, TRACK.length / 64, circuit.sprint);
  const playerResult = results.find(result => result.driverId === "player");
  careerLastResult.textContent = `Qualificação simulada: P${playerResult.position} de 22. Grelha definida para ${circuit.sprint ? "a Sprint" : "a corrida"}.`;
  persistCareer("Qualificação simulada e grelha guardada.");
  renderCareerHub();
}

function beginNewSeason(teamId = careerState && careerState.teamId) {
  if (!careerState) return;
  try {
    startNewSeason(careerState, teamId);
    selectedCircuit = careerCircuit(careerState);
    configureCircuit(selectedCircuit);
    buildTrackScene(scene);
    sunlight.shadow.needsUpdate = true;
    sessionType = "qualifying";
    sessionLaps = 1;
    updateCircuitHeader();
    resetRace();
    persistCareer("Nova temporada iniciada.");
    renderCareerHub();
  } catch (error) {
    setCareerStatus(error.message, "error");
  }
}

function startRace() {
  if (!vehicleModelTemplate) {
    updateAnnouncement("A corrida não pode começar sem o modelo 3D do carro.");
    return;
  }
  if (raceFinished) resetRace();
  raceAudio.unlock();
  raceRunning = true;
  raceFinished = false;
  startSequence = {
    active: true,
    elapsed: 0,
    litCount: 1,
    releaseDelay: 0.5 + Math.random() * 1.7
  };
  cars.forEach(car => {
    car.gridLocked = true;
  });
  setStartLights(startSequence.litCount);
  raceAudio.playStartBeep(startSequence.litCount);
  overlay.hidden = true;
  pauseButton.disabled = false;
  pauseButton.textContent = "PAUSAR";
  startButton.textContent = "SEQUÊNCIA DE PARTIDA";
  raceState.textContent = "PARTIDA · 1/5";
  canvas.focus({ preventScroll: true });
  updateAnnouncement("Partida: acelera para subir as RPM.");
}

const GRID_REV_CONTROLS = Object.freeze({
  throttle: true,
  brake: false,
  steer: 0,
  drs: false,
  ers: false
});

function updateStartSequence(deltaTime, realDeltaTime) {
  startSequence.elapsed += realDeltaTime;
  const targetLightCount = Math.min(5, Math.floor(startSequence.elapsed) + 1);
  while (startSequence.litCount < targetLightCount) {
    startSequence.litCount += 1;
    setStartLights(startSequence.litCount);
    raceAudio.playStartBeep(startSequence.litCount);
  }

  if (startSequence.elapsed >= 4 + startSequence.releaseDelay) {
    startSequence.active = false;
    setStartLights(0);
    cars.forEach(car => {
      car.gridLocked = false;
      car.lapStartedAt = 0;
    });
    raceAudio.playLightsOut();
    updateAnnouncement("Luzes apagadas. Boa corrida!");
    return false;
  }

  const playerControls = readPlayerControls();
  cars.forEach(car => {
    updateCar(
      car,
      car.player ? playerControls : GRID_REV_CONTROLS,
      deltaTime,
      cars,
      0
    );
  });
  return true;
}

function pauseRace() {
  if (!raceRunning || pitStop.phase === "service") return;
  raceRunning = false;
  overlay.hidden = false;
  overlayKicker.textContent = startSequence.active ? "PARTIDA EM PAUSA" : "CORRIDA EM PAUSA";
  overlayTitle.textContent = startSequence.active
    ? "Aguarda pelas luzes de partida."
    : "Respira e prepara a próxima curva.";
  overlayCopy.textContent = startSequence.active
    ? "A contagem está em pausa e os carros continuam presos à grelha."
    : "A corrida está em pausa. Retoma com o botão ou com Escape.";
  startButton.textContent = "RETOMAR CORRIDA";
  pauseButton.textContent = "RETOMAR";
  raceState.textContent = startSequence.active ? "PARTIDA EM PAUSA" : "CORRIDA EM PAUSA";
  updateAnnouncement(startSequence.active ? "Partida em pausa." : "Corrida em pausa.");
}

function resumeRace() {
  if (raceFinished) return;
  raceRunning = true;
  overlay.hidden = true;
  overlayKicker.textContent = weekendLabel.textContent;
  pauseButton.textContent = "PAUSAR";
  startButton.textContent = startSequence.active ? "SEQUÊNCIA DE PARTIDA" : "INICIAR SESSÃO";
  raceState.textContent = startSequence.active
    ? `PARTIDA · ${startSequence.litCount}/5`
    : "CORRIDA EM CURSO";
  updateAnnouncement(startSequence.active
    ? "Partida retomada. Acelera para subir as RPM."
    : "Corrida retomada.");
}

function resetRace() {
  raceRunning = false;
  raceFinished = false;
  startSequence = { active: false, elapsed: 0, litCount: 0, releaseDelay: 0 };
  setStartLights(0);
  careerSessionCompleted = false;
  pitStop = { phase: "idle", target: 0.5, remaining: 0, selectedTyre: "medium", resumeAfterStop: false };
  lastPitLap = -1;
  elapsed = 0;
  peakRaceHumidity = 0;
  playerWasOffTrack = false;
  rainWasStarted = false;
  dryCompoundsUsed.clear();
  hudUpdateTimer = 0;
  pressedKeys.clear();
  pitOverlay.hidden = true;
  pitSelectPanel.hidden = false;
  pitReflexPanel.hidden = true;
  pitServicePanel.hidden = true;
  raceResultPanel.hidden = true;
  overlayCopy.hidden = false;
  Object.assign(weatherState, createWeatherState(selectedCircuit));
  TRACK.wetness = weatherState.humidity / 100;
  updateTrackSurface(TRACK.wetness);
  peakRaceHumidity = weatherState.humidity;
  overlay.hidden = false;
  overlayKicker.textContent = weekendLabel.textContent;
  overlayTitle.textContent = "A grelha está pronta.";
  overlayCopy.textContent = "22 carros na grelha. Espera pelas cinco luzes e acelera em ponto-morto para preparar as RPM. Usa WASD ou as setas para conduzir, Espaço para DRS, Shift para ERS e B para pedir uma paragem na entrada marcada.";
  startButton.textContent = "INICIAR CORRIDA";
  pauseButton.textContent = "PAUSAR";
  pauseButton.disabled = true;
  resetButton.disabled = false;
  createGrid();
  const player = cars.find(car => car.player);
  if (player && sessionType === "race" && weatherState.humidity < 68) {
    dryCompoundsUsed.add(player.tyre);
  }
  cameraPosition.set(0, 90, 150);
  cameraTarget.set(0, 0, 80);
  updateCarModels();
  updateHud();
}

function finalizeCareerSession() {
  if (!careerState || careerSessionCompleted) return null;
  const player = cars.find(car => car.player);
  if (!player) throw new Error("Não foi possível encontrar o piloto da carreira.");

  if (sessionType === "qualifying") {
    const simulated = generateQualifyingResults(careerState, TRACK.length / 64);
    const playerSimulated = simulated.find(result => result.driverId === "player");
    const actualTime = player.bestLap === null ? playerSimulated.time + 3 : player.bestLap;
    const results = simulated.map(result => result.driverId === "player"
      ? { ...result, time: actualTime }
      : result);
    const ordered = completeQualifying(careerState, results, selectedCircuit.sprint);
    const playerPosition = ordered.findIndex(result => result.driverId === "player") + 1;
    careerLastResult.textContent = `Qualificação: P${playerPosition} · ${formatClock(actualTime)}.`;
    persistCareer("Qualificação concluída. A grelha foi guardada.");
    renderCareerHub();
    overlayTitle.textContent = "Grelha definida.";
    overlayCopy.textContent = `Qualificaste-te em P${playerPosition}. Regressa à garagem para preparar ${selectedCircuit.sprint ? "a Sprint" : "a corrida principal"}.`;
    careerSessionCompleted = true;
    return null;
  } else {
    const order = getRaceOrder().map(car => car.id);
    const fastestLapId = sessionType === "race"
      ? [...cars]
        .map(car => {
          const performance = car.performance || {};
          const fallbackPace = 47 + car.skill * 12
            + ((performance.powerUnit || 1) - 1) * 0.5
            + ((performance.aerodynamics || 1) - 1) * 0.65;
          return {
            id: car.id,
            time: car.bestLap === null ? TRACK.length / fallbackPace : car.bestLap
          };
        })
        .sort((first, second) => first.time - second.time)[0].id
      : null;
    const result = completeRaceWeekend(careerState, {
      sessionType,
      order,
      fastestLapId,
      dryCompoundsUsed: dryCompoundsUsed.size,
      raceWasWet: peakRaceHumidity >= 68,
      mechanicalFault: player.mechanicalFault,
      crashIncident: player.crashIncident,
      circuit: selectedCircuit
    });
    const resultMessage = sessionType === "sprint"
      ? `Sprint concluída em P${result.playerPosition}. Ganhaste ${result.playerPoints} pontos; a chegada define a grelha principal.`
      : `Corrida concluída em P${result.playerPosition}. ${result.raceEligible
        ? `Pontuação: ${result.playerPoints} pontos.`
        : "Sem pontos: faltou usar dois compostos diferentes em piso seco."}${player.crashIncident ? " Acidente registado: reputação penalizada." : ""}`;
    careerLastResult.textContent = resultMessage;
    persistCareer("Resultado guardado. A classificação foi atualizada.");
    renderCareerHub();
    overlayTitle.textContent = sessionType === "sprint" ? "Sprint concluída." : "Corrida concluída.";
    overlayCopy.textContent = resultMessage;
    careerSessionCompleted = true;
    return { result, fastestLapId };
  }
}

function finishRace() {
  raceRunning = false;
  raceFinished = true;
  startSequence.active = false;
  cars.forEach(car => {
    car.gridLocked = false;
  });
  setStartLights(0);
  let sessionOutcome = null;
  try {
    sessionOutcome = finalizeCareerSession();
  } catch (error) {
    setCareerStatus(error.message, "error");
    updateAnnouncement(error.message);
  }
  pitOverlay.hidden = true;
  overlay.hidden = false;
  overlayKicker.textContent = sessionType === "qualifying" ? "QUALIFICAÇÃO CONCLUÍDA" : "BANDEIRA AXADREZADA";
  if (!careerSessionCompleted) {
    overlayTitle.textContent = "Sessão concluída.";
    overlayCopy.textContent = "O resultado não pôde ser registado. Consulta o estado da carreira na garagem.";
  }
  if (sessionType !== "qualifying") renderRaceResults(sessionOutcome);
  else {
    raceResultPanel.hidden = true;
    overlayCopy.hidden = false;
    startButton.textContent = "VOLTAR À GARAGEM";
  }
  if (!careerSessionCompleted && sessionType !== "qualifying") startButton.textContent = "REINICIAR CORRIDA";
  pauseButton.disabled = true;
  resetButton.disabled = true;
  raceState.textContent = "CORRIDA CONCLUÍDA";
  updateAnnouncement(careerSessionCompleted ? "Sessão concluída. Regressa à garagem para continuar o fim de semana." : "A sessão terminou.");
  updateHud();
}

function updateRace(deltaTime, realDeltaTime) {
  if (!raceRunning) return;
  if (startSequence.active && updateStartSequence(deltaTime, realDeltaTime)) return;
  elapsed += deltaTime;
  const player = cars.find(car => car.player);
  const humidity = updateWeather(weatherState, deltaTime, player ? player.lapsCompleted : 0);
  peakRaceHumidity = Math.max(peakRaceHumidity, humidity);
  if (weatherState.rainStarted && !rainWasStarted) {
    raceAudio.playRadio();
    updateAnnouncement("Rádio: chuva a começar. Revê a escolha de pneus.");
  }
  rainWasStarted = weatherState.rainStarted;
  TRACK.wetness = humidity / 100;
  updateTrackSurface(TRACK.wetness);
  const aiControls = new Map(
    cars.filter(car => !car.player).map(car => [
      car.id,
      getAiControls(car, cars, deltaTime, elapsed, aiDifficulty)
    ])
  );
  const playerControls = readPlayerControls();

  cars.forEach(car => {
    if (car.player && pitStop.phase === "service") {
      car.speed = 0;
      car.ersActive = false;
      pitStop.remaining = Math.max(0, pitStop.remaining - deltaTime);
      pitServiceTime.textContent = `${pitStop.remaining.toFixed(1)} s`;
      return;
    }
    updateCar(
      car,
      car.player ? playerControls : aiControls.get(car.id),
      deltaTime,
      cars,
      elapsed
    );
  });
  resolveCarCollisions(cars, elapsed);
  if (player) {
    if (player.offTrack && !playerWasOffTrack) raceAudio.playRadio();
    playerWasOffTrack = player.offTrack;
  }

  if (pitStop.phase === "service" && pitStop.remaining <= 0) {
    if (player) {
      player.tyre = pitStop.selectedTyre;
      player.tyreWear = 0;
      player.speed = 0;
      player.pitState = "laneExit";
      player.pitStopRequested = false;
      if (sessionType === "race" && humidity < 68) dryCompoundsUsed.add(player.tyre);
    }
    pitStop.phase = "idle";
    pitOverlay.hidden = true;
    updateAnnouncement("Paragem concluída. Pneus novos prontos.");
  }

  if (player && player.pitStopRequested && pitStop.phase === "idle") openPitStop();
  if (player && player.finished && !raceFinished) finishRace();
}

function renderFrame(timestamp) {
  if (gameLayout.hidden) {
    previousFrame = 0;
    requestAnimationFrame(renderFrame);
    return;
  }
  const realDeltaTime = previousFrame === 0 ? 0 : (timestamp - previousFrame) / 1000;
  const deltaTime = Math.min(realDeltaTime, 0.033);
  previousFrame = timestamp;
  visualTime = timestamp / 1000;

  updateRace(deltaTime, realDeltaTime);
  updateCarModels(deltaTime);
  updateVehicleParticles(deltaTime);
  sparkPool.update(deltaTime);
  tyreParticlePool.update(deltaTime);
  updateRainField(deltaTime);
  updateWindLines();
  updateTrackDecorations(visualTime);
  updateCamera(deltaTime);

  hudUpdateTimer += realDeltaTime;
  if (hudUpdateTimer >= 0.2) {
    hudUpdateTimer = 0;
    updateHud();
  }

  renderer.render(scene, camera);
  requestAnimationFrame(renderFrame);
}

window.addEventListener("keydown", event => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Escape"].includes(event.code)) {
    event.preventDefault();
  }
  if (event.code === "KeyC" && !event.repeat) cycleCamera();
  if (event.code === "KeyB" && !event.repeat) requestPitStop();
  if (event.code === "Escape" && raceRunning) pauseRace();
  else if (event.code === "Escape" && !raceRunning && !raceFinished && !overlay.hidden) resumeRace();
  pressedKeys.add(event.code);
});

window.addEventListener("keyup", event => {
  pressedKeys.delete(event.code);
});

window.addEventListener("blur", () => {
  pressedKeys.clear();
  if (raceRunning) pauseRace();
});
window.addEventListener("pagehide", raceAudio.destroy, { once: true });

aiDifficultySelect.addEventListener("change", () => {
  aiDifficulty = aiDifficultySelect.value;
  const difficultyName = aiDifficultySelect.selectedOptions[0].textContent;
  setCareerStatus(`Dificuldade da IA: ${difficultyName}.`, "success");
  updateAnnouncement(`Dificuldade da IA definida: ${difficultyName}.`);
});

audioToggleButton.addEventListener("click", () => {
  const muted = raceAudio.toggleMute();
  audioToggleButton.textContent = muted ? "SOM: MUDO" : "SOM: LIGADO";
  audioToggleButton.setAttribute("aria-pressed", String(!muted));
  audioToggleButton.setAttribute("aria-label", muted ? "Ativar som" : "Silenciar áudio");
});

careerForm.addEventListener("submit", event => {
  event.preventDefault();
  try {
    careerState = createCareerState({
      driverName: careerDriverNameInput.value,
      acronym: careerDriverAcronymInput.value,
      teamId: careerTeamSelect.value
    });
    careerLoadError = "";
    sessionType = "qualifying";
    sessionLaps = 1;
    selectedCircuit = careerCircuit(careerState);
    configureCircuit(selectedCircuit);
    buildTrackScene(scene);
    updateCircuitHeader();
    resetRace();
    persistCareer("Contrato assinado. A carreira foi criada e guardada.");
    renderCareerHub();
    gameLayout.hidden = true;
  } catch (error) {
    setCareerStatus(error.message, "error");
  }
});

careerHotlapButton.addEventListener("click", () => beginCareerSession("qualifying"));
careerSimQualifyingButton.addEventListener("click", simulateCareerQualifying);
careerSprintButton.addEventListener("click", () => beginCareerSession("sprint"));
careerMainRaceButton.addEventListener("click", () => beginCareerSession("race"));
careerNewSeasonButton.addEventListener("click", () => beginNewSeason());
careerExportButton.addEventListener("click", () => {
  if (!careerState) return;
  try {
    const backup = new Blob([exportCareer(careerState)], { type: "application/json" });
    const url = URL.createObjectURL(backup);
    const link = document.createElement("a");
    link.href = url;
    link.download = `volta-aberta-temporada-${careerState.season}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setCareerStatus("Backup JSON exportado.", "success");
  } catch (error) {
    setCareerStatus(error.message, "error");
  }
});
careerImportTrigger.addEventListener("click", () => careerImportFile.click());
careerImportFile.addEventListener("change", async () => {
  const file = careerImportFile.files && careerImportFile.files[0];
  if (!file) return;
  try {
    const imported = importCareer(await file.text());
    careerState = imported;
    careerLoadError = "";
    selectedCircuit = careerCircuit(careerState);
    configureCircuit(selectedCircuit);
    buildTrackScene(scene);
    if (careerState.stage === "qualifying") {
      sessionType = "qualifying";
      sessionLaps = 1;
    } else if (careerState.stage === "sprint") {
      sessionType = "sprint";
      sessionLaps = 2;
    } else {
      sessionType = "race";
      sessionLaps = 6;
    }
    updateCircuitHeader();
    resetRace();
    persistCareer("Backup importado e guardado.");
    renderCareerHub();
    gameLayout.hidden = true;
  } catch (error) {
    setCareerStatus(error.message, "error");
  } finally {
    careerImportFile.value = "";
  }
});

startButton.addEventListener("click", () => {
  if (raceRunning) return;
  if (careerSessionCompleted) {
    returnToCareerHub();
    return;
  }
  if (raceFinished) {
    resetRace();
    return;
  }
  if (!raceFinished && (startSequence.active || elapsed > 0)) resumeRace();
  else startRace();
});

pauseButton.addEventListener("click", () => {
  if (raceRunning) pauseRace();
  else if (!raceFinished) resumeRace();
});

resetButton.addEventListener("click", resetRace);
cameraButton.addEventListener("click", cycleCamera);
pitCallButton.addEventListener("click", requestPitStop);
pitStartButton.addEventListener("click", startPitReflex);
pitReflexTrack.addEventListener("click", finishPitReflex);
circuitSelect.addEventListener("change", changeCircuit);

if (careerState) {
  careerTeamSelect.value = careerState.teamId;
  if (careerState.stage === "qualifying") {
    sessionType = "qualifying";
    sessionLaps = 1;
  } else if (careerState.stage === "sprint") {
    sessionType = "sprint";
    sessionLaps = 2;
  } else {
    sessionType = "race";
    sessionLaps = 6;
  }
}
updateCircuitHeader();
showCareerHub();
if (getPitLaneClearance() < TRACK.width / 2 + 5.5) {
  console.warn("A faixa da pit lane está demasiado próxima da pista principal.");
}
requestAnimationFrame(renderFrame);

async function initializeVehicleModels() {
  preparingSession = true;
  startButton.disabled = true;
  raceState.textContent = "A CARREGAR MODELO DO CARRO";
  let dracoLoader;
  try {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
    loader.setDRACOLoader(dracoLoader);
    const [carGltf, startGantry, pitBuilding, grandstand, tree, barrier] = await Promise.all([
      loader.loadAsync(new URL("../models/f1_car.glb", import.meta.url).href),
      loadOptionalTrackModel(loader, "start_gantry.glb"),
      loadOptionalTrackModel(loader, "pit_building.glb"),
      loadOptionalTrackModel(loader, "grandstand.glb"),
      loadOptionalTrackModel(loader, "tree.glb"),
      loadOptionalTrackModel(loader, "barrier.glb")
    ]);
    vehicleModelTemplate = prepareVehicleModel(carGltf.scene);
    setTrackModels({ startGantry, pitBuilding, grandstand, tree, barrier });
    buildTrackScene(scene);
    sunlight.shadow.needsUpdate = true;
    createGrid();
    cameraPosition.set(0, 90, 150);
    cameraTarget.set(0, 0, 80);
    updateCarModels();
    updateHud();
    startButton.disabled = false;
  } catch (error) {
    console.error("Não foi possível carregar o modelo 3D do carro.", error);
    startButton.textContent = "MODELO INDISPONÍVEL";
    overlayTitle.textContent = "Não foi possível carregar o carro.";
    overlayCopy.textContent = "Confirma que models/f1_car.glb está disponível e tenta recarregar a página.";
    raceState.textContent = "ERRO AO CARREGAR MODELO";
    setCareerStatus("Não foi possível carregar models/f1_car.glb.", "error");
    updateAnnouncement("A corrida está indisponível porque o modelo 3D não foi carregado.");
  } finally {
    if (dracoLoader) dracoLoader.dispose();
    preparingSession = false;
  }
}

initializeVehicleModels();

async function loadOptionalTrackModel(loader, fileName) {
  const assetPath = `../models/${fileName}`;
  try {
    return (await loader.loadAsync(new URL(assetPath, import.meta.url).href)).scene;
  } catch (error) {
    console.warn(`Não foi possível carregar models/${fileName}; será usada a versão procedural.`, error);
    return null;
  }
}
