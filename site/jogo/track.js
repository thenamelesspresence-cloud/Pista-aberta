import * as THREE from "three";
import { CIRCUITS, getCircuitById } from "./circuits.js";
import { PIT_SPEED_LIMIT_KMH } from "./strategy.js";

export const TRACK = {
  id: "serra-atlantico",
  name: "Serra do Atlântico",
  location: "Portugal",
  theme: "coastal",
  width: 24,
  wallOffset: 28,
  length: 0,
  wetness: 0.08,
  drsStart: 0.012,
  drsEnd: 0.13,
  drsZones: [],
  pitSpeedLimit: PIT_SPEED_LIMIT_KMH,
  sampleCount: 900,
  bounds: null
};
const BARRIER_SPAN_FACTOR = 1.08;
const BARRIER_SEGMENT_SPACING = 30;
const BARRIER_REFERENCE_SPACING = 12;
const BARRIER_SCALE_FACTOR = 2;
const FALLBACK_BARRIER_HEIGHT = 10.2;
const FALLBACK_BARRIER_HALF_THICKNESS = 0.9;

export let trackCurve;
export let pitLaneCurve;
export let pitEntryCurve;
export let pitExitCurve;
export const PIT_LANE = {
  width: 11,
  offset: 52,
  start: 0.89,
  end: 1.11,
  entryWindowStart: 0.82,
  entryWindowEnd: 0.9,
  exitWindowStart: 0.11,
  exitWindowEnd: 0.17,
  boxProgress: 0.52,
  length: 0
};

let trackSamples = [];
let pitSamples = [];
let pitEntrySamples = [];
let pitExitSamples = [];
let decorationPaths = [];
let trackSpatialIndex;
let pitSpatialIndex;
let pitEntrySpatialIndex;
let pitExitSpatialIndex;
let activeCircuit = CIRCUITS[0];
let trackVisualGroup = null;
let trackModelGroup = null;
let trackModels = {
  startGantry: null,
  pitBuilding: null,
  grandstand: null,
  tree: null,
  barrier: null
};
let barrierCollisionSegments = [];
const trackModelPartsCache = new WeakMap();
let trackSurfaceMaterials = [];
let startLightInstances = null;
const pitLaneStart = 0.89;
const pitLaneEnd = 1.11;
const animatedFlags = [];

function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function findSafeDecorationLocation(random, footprintRadius = 0, attempts = 1200) {
  const bounds = TRACK.bounds || { centerX: 0, centerZ: 0, width: 700, depth: 600 };
  const halfWidth = Math.max(720, bounds.width / 2 + 420);
  const halfDepth = Math.max(680, bounds.depth / 2 + 420);
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const x = bounds.centerX - halfWidth + random() * halfWidth * 2;
    const z = bounds.centerZ - halfDepth + random() * halfDepth * 2;
    if (isDecorationPositionSafe(x, z, footprintRadius)) return { x, z };
  }
  return null;
}

export function configureCircuit(circuit, realAnchors = null) {
  animatedFlags.length = 0;
  barrierCollisionSegments = [];
  activeCircuit = getCircuitById(circuit && circuit.id);
  const sourceAnchors = Array.isArray(realAnchors) && realAnchors.length >= 8
    ? realAnchors
    : activeCircuit.anchors;
  const anchors = sourceAnchors.map(anchor => new THREE.Vector3(...anchor));
  Object.assign(TRACK, {
    id: activeCircuit.id,
    name: activeCircuit.name,
    location: activeCircuit.location,
    theme: activeCircuit.theme,
    width: activeCircuit.width,
    wallOffset: activeCircuit.wallOffset,
    drsZones: activeCircuit.drsZones.map(zone => [...zone]),
    drsStart: activeCircuit.drsZones[0][0],
    drsEnd: activeCircuit.drsZones[0][1]
  });
  Object.assign(PIT_LANE, { offset: activeCircuit.pitLaneOffset });

  trackCurve = new THREE.CatmullRomCurve3(anchors, true, "centripetal", 0.5);
  trackCurve.arcLengthDivisions = TRACK.sampleCount * 2;
  TRACK.length = trackCurve.getLength();
  trackSamples = sampleCurve(trackCurve, TRACK.sampleCount);
  const bounds = new THREE.Box3().setFromPoints(trackSamples.map(sample => sample.center));
  const boundsCenter = bounds.getCenter(new THREE.Vector3());
  const boundsSize = bounds.getSize(new THREE.Vector3());
  TRACK.bounds = {
    centerX: boundsCenter.x,
    centerZ: boundsCenter.z,
    width: boundsSize.x,
    depth: boundsSize.z
  };

  const pitLanePoints = [];
  for (let index = 0; index <= 72; index += 1) {
    const progress = pitLaneStart + (pitLaneEnd - pitLaneStart) * index / 72;
    const position = getTrackPointAt(progress);
    pitLanePoints.push(position.center.addScaledVector(position.normal, -PIT_LANE.offset));
  }
  pitLaneCurve = new THREE.CatmullRomCurve3(pitLanePoints, false, "centripetal", 0.5);
  pitLaneCurve.arcLengthDivisions = 360;
  PIT_LANE.start = pitLaneStart;
  PIT_LANE.end = pitLaneEnd;
  PIT_LANE.length = pitLaneCurve.getLength();
  pitSamples = sampleCurve(pitLaneCurve, 360);

  const entryPoints = [
    getTrackPointAt(PIT_LANE.entryWindowStart).center,
    getTrackPointAt(0.846).center.addScaledVector(getTrackPointAt(0.846).normal, -PIT_LANE.offset * 0.2),
    getTrackPointAt(0.862).center.addScaledVector(getTrackPointAt(0.862).normal, -PIT_LANE.offset * 0.48),
    getTrackPointAt(0.878).center.addScaledVector(getTrackPointAt(0.878).normal, -PIT_LANE.offset * 0.82),
    pitLaneCurve.getPointAt(0)
  ];
  pitEntryCurve = new THREE.CatmullRomCurve3(entryPoints, false, "centripetal", 0.5);
  pitEntryCurve.arcLengthDivisions = 180;
  pitEntrySamples = sampleCurve(pitEntryCurve, 180);

  const exitPoints = [
    pitLaneCurve.getPointAt(1),
    getTrackPointAt(1.122).center.addScaledVector(getTrackPointAt(1.122).normal, -PIT_LANE.offset * 0.82),
    getTrackPointAt(1.138).center.addScaledVector(getTrackPointAt(1.138).normal, -PIT_LANE.offset * 0.48),
    getTrackPointAt(1.154).center.addScaledVector(getTrackPointAt(1.154).normal, -PIT_LANE.offset * 0.18),
    getTrackPointAt(1.17).center
  ];
  pitExitCurve = new THREE.CatmullRomCurve3(exitPoints, false, "centripetal", 0.5);
  pitExitCurve.arcLengthDivisions = 180;
  pitExitSamples = sampleCurve(pitExitCurve, 180);

  trackSpatialIndex = buildSpatialIndex(trackSamples, 32, 64);
  pitSpatialIndex = buildSpatialIndex(pitSamples, 32, 64);
  pitEntrySpatialIndex = buildSpatialIndex(pitEntrySamples, 32, 64);
  pitExitSpatialIndex = buildSpatialIndex(pitExitSamples, 32, 64);
  decorationPaths = [
    sampleCurve(trackCurve, 500),
    sampleCurve(pitLaneCurve, 500),
    sampleCurve(pitEntryCurve, 250),
    sampleCurve(pitExitCurve, 250)
  ];
  return activeCircuit;
}

configureCircuit(CIRCUITS[0]);

export function setTrackModels(models = {}) {
  trackModels = {
    startGantry: models.startGantry || null,
    pitBuilding: models.pitBuilding || null,
    grandstand: models.grandstand || null,
    tree: models.tree || null,
    barrier: models.barrier || null
  };
}

export function getBarrierCollisionSegments() {
  return barrierCollisionSegments;
}

export function wrapProgress(progress) {
  return ((progress % 1) + 1) % 1;
}

export function getTrackPointAt(progress) {
  const t = wrapProgress(progress);
  const center = trackCurve.getPointAt(t);
  const tangent = trackCurve.getTangentAt(t);
  const flatTangent = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
  const normal = new THREE.Vector3(-flatTangent.z, 0, flatTangent.x);

  return { center, tangent, flatTangent, normal, progress: t };
}

export function getTrackPosition(x, z) {
  const position = findNearestSample(trackSamples, x, z, true, trackSpatialIndex);
  const trackPoint = getTrackPointAt(position.progress);
  const offset = new THREE.Vector3(x - position.x, 0, z - position.z);
  const lateral = offset.dot(trackPoint.normal);

  return {
    ...position,
    ...trackPoint,
    x: position.x,
    z: position.z,
    distance: Math.sqrt(position.distanceSquared),
    lateral,
    onTrack: Math.abs(lateral) <= TRACK.width / 2 + 5
  };
}

export function getPitLanePosition(x, z) {
  const position = getPitRoutePosition(x, z, "lane");
  return {
    ...position,
    inPitLane: position.distance <= PIT_LANE.width / 2 + 2
      && Math.abs(position.lateral) <= PIT_LANE.width / 2 + 2
  };
}

export function getPitRoutePosition(x, z, route) {
  const routeData = route === "entry"
    ? { curve: pitEntryCurve, samples: pitEntrySamples, index: pitEntrySpatialIndex }
    : route === "exit"
      ? { curve: pitExitCurve, samples: pitExitSamples, index: pitExitSpatialIndex }
      : { curve: pitLaneCurve, samples: pitSamples, index: pitSpatialIndex };
  const nearest = findNearestSample(routeData.samples, x, z, false, routeData.index);
  const progress = THREE.MathUtils.clamp(nearest.progress, 0, 1);
  const center = routeData.curve.getPointAt(progress);
  const tangent = routeData.curve.getTangentAt(progress);
  const flatTangent = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
  const normal = new THREE.Vector3(-flatTangent.z, 0, flatTangent.x);
  const lateral = (x - nearest.x) * normal.x + (z - nearest.z) * normal.z;
  return {
    ...nearest,
    center,
    tangent,
    flatTangent,
    normal,
    progress,
    length: routeData.curve.getLength(),
    distance: Math.sqrt(nearest.distanceSquared),
    lateral
  };
}

export function getPitRouteTarget(route, progress) {
  const curve = route === "entry" ? pitEntryCurve
    : route === "exit" ? pitExitCurve
      : pitLaneCurve;
  return curve.getPointAt(THREE.MathUtils.clamp(progress, 0, 1));
}

export function isPitEntryWindow(progress) {
  const normalized = wrapProgress(progress);
  return normalized >= PIT_LANE.entryWindowStart && normalized <= PIT_LANE.entryWindowEnd;
}

export function isDecorationPositionSafe(x, z, footprintRadius = 0) {
  const clearance = Math.max(TRACK.width * 1.45, TRACK.width / 2 + footprintRadius);
  const clearanceSquared = clearance * clearance;
  for (const path of decorationPaths) {
    for (let index = 0; index < path.length - 1; index += 1) {
      const first = path[index];
      const second = path[index + 1];
      const dx = second.x - first.x;
      const dz = second.z - first.z;
      const lengthSquared = dx * dx + dz * dz;
      const fraction = lengthSquared === 0
        ? 0
        : THREE.MathUtils.clamp(((x - first.x) * dx + (z - first.z) * dz) / lengthSquared, 0, 1);
      const nearestX = first.x + dx * fraction;
      const nearestZ = first.z + dz * fraction;
      const distanceX = x - nearestX;
      const distanceZ = z - nearestZ;
      if (distanceX * distanceX + distanceZ * distanceZ <= clearanceSquared) return false;
    }
  }
  return true;
}

export function isInDrsZone(progress) {
  const t = wrapProgress(progress);
  return TRACK.drsZones.some(([start, end]) => (
    start <= end ? t >= start && t <= end : t >= start || t <= end
  ));
}

function sampleCurve(curve, count) {
  const samples = [];
  let distance = 0;
  let previous = null;

  for (let index = 0; index <= count; index += 1) {
    const t = index / count;
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const flatTangent = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
    const normal = new THREE.Vector3(-flatTangent.z, 0, flatTangent.x);

    if (previous) distance += center.distanceTo(previous);
    samples.push({
      center,
      tangent,
      flatTangent,
      normal,
      x: center.x,
      z: center.z,
      progress: t,
      distanceAlong: distance
    });
    previous = center;
  }

  return samples;
}

function buildSpatialIndex(samples, cellSize, padding) {
  const index = new Map();
  const keyFor = (cellX, cellZ) => `${cellX},${cellZ}`;

  for (let segment = 0; segment < samples.length - 1; segment += 1) {
    const first = samples[segment];
    const second = samples[segment + 1];
    const minCellX = Math.floor((Math.min(first.x, second.x) - padding) / cellSize);
    const maxCellX = Math.floor((Math.max(first.x, second.x) + padding) / cellSize);
    const minCellZ = Math.floor((Math.min(first.z, second.z) - padding) / cellSize);
    const maxCellZ = Math.floor((Math.max(first.z, second.z) + padding) / cellSize);

    for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
      for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ += 1) {
        const key = keyFor(cellX, cellZ);
        const candidates = index.get(key) || [];
        candidates.push(segment);
        index.set(key, candidates);
      }
    }
  }

  return { cells: index, cellSize, keyFor };
}

function findNearestSample(samples, x, z, closed, spatialIndex) {
  let nearest = null;
  const cellX = Math.floor(x / spatialIndex.cellSize);
  const cellZ = Math.floor(z / spatialIndex.cellSize);
  const indexedCandidates = spatialIndex.cells.get(spatialIndex.keyFor(cellX, cellZ));
  const candidateCount = indexedCandidates && indexedCandidates.length
    ? indexedCandidates.length
    : samples.length - 1;

  for (let candidateIndex = 0; candidateIndex < candidateCount; candidateIndex += 1) {
    const index = indexedCandidates && indexedCandidates.length
      ? indexedCandidates[candidateIndex]
      : candidateIndex;
    const first = samples[index];
    const second = samples[index + 1];
    const dx = second.x - first.x;
    const dz = second.z - first.z;
    const lengthSquared = dx * dx + dz * dz;
    const fraction = lengthSquared === 0
      ? 0
      : THREE.MathUtils.clamp(((x - first.x) * dx + (z - first.z) * dz) / lengthSquared, 0, 1);
    const nearestX = first.x + dx * fraction;
    const nearestZ = first.z + dz * fraction;
    const distanceSquared = (x - nearestX) ** 2 + (z - nearestZ) ** 2;

    if (!nearest || distanceSquared < nearest.distanceSquared) {
      nearest = {
        x: nearestX,
        z: nearestZ,
        distanceSquared,
        progress: first.progress + (second.progress - first.progress) * fraction,
        distanceAlong: first.distanceAlong + (second.distanceAlong - first.distanceAlong) * fraction,
        flatTangent: first.flatTangent.clone().lerp(second.flatTangent, fraction).normalize(),
        normal: first.normal.clone().lerp(second.normal, fraction).normalize()
      };
    }
  }

  if (closed && nearest) nearest.progress = wrapProgress(nearest.progress);
  return nearest;
}

function createRibbonGeometry(samples, halfWidth, yLift = 0, repeatDistance = 32) {
  const positions = [];
  const uvs = [];
  const indices = [];

  samples.forEach((sample, index) => {
    const left = sample.center.clone().addScaledVector(sample.normal, halfWidth);
    const right = sample.center.clone().addScaledVector(sample.normal, -halfWidth);
    left.y += yLift;
    right.y += yLift;
    positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
    const u = sample.distanceAlong / repeatDistance;
    uvs.push(u, 0, u, 1);

    if (index < samples.length - 1) {
      const base = index * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createAsphaltTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  const image = context.createImageData(canvas.width, canvas.height);
  const bumpImage = context.createImageData(canvas.width, canvas.height);
  const roughnessImage = context.createImageData(canvas.width, canvas.height);
  const random = createRandom(48271);

  for (let index = 0; index < image.data.length; index += 4) {
    const grain = Math.floor(random() * 23) - 11;
    const stone = random() > 0.996 ? 12 : 0;
    image.data[index] = 79 + grain + stone;
    image.data[index + 1] = 84 + grain + stone;
    image.data[index + 2] = 88 + grain + stone;
    image.data[index + 3] = 255;
    const bump = 126 + grain;
    bumpImage.data[index] = bump;
    bumpImage.data[index + 1] = bump;
    bumpImage.data[index + 2] = bump;
    bumpImage.data[index + 3] = 255;
    const roughness = 180 + Math.floor(random() * 46);
    roughnessImage.data[index] = roughness;
    roughnessImage.data[index + 1] = roughness;
    roughnessImage.data[index + 2] = roughness;
    roughnessImage.data[index + 3] = 255;
  }

  context.putImageData(image, 0, 0);
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = canvas.width;
  bumpCanvas.height = canvas.height;
  bumpCanvas.getContext("2d").putImageData(bumpImage, 0, 0);
  const roughnessCanvas = document.createElement("canvas");
  roughnessCanvas.width = canvas.width;
  roughnessCanvas.height = canvas.height;
  roughnessCanvas.getContext("2d").putImageData(roughnessImage, 0, 0);
  const textures = [
    new THREE.CanvasTexture(canvas),
    new THREE.CanvasTexture(bumpCanvas),
    new THREE.CanvasTexture(roughnessCanvas)
  ];
  textures.forEach((texture, index) => {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = index === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = 8;
  });
  return { map: textures[0], bumpMap: textures[1], roughnessMap: textures[2] };
}

function createTerrainTexture(theme, width, depth) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  const image = context.createImageData(canvas.width, canvas.height);
  const seeds = { coastal: 5101, forest: 5107, desert: 5113, urban: 5119 };
  const random = createRandom(seeds[theme] || 5123);

  for (let index = 0; index < image.data.length; index += 4) {
    const grain = Math.floor(random() * 43) - 21;
    const speckle = random() > 0.985 ? (random() > 0.5 ? 24 : -24) : 0;
    const value = THREE.MathUtils.clamp(198 + grain + speckle, 0, 255);
    image.data[index] = value;
    image.data[index + 1] = THREE.MathUtils.clamp(value + 2, 0, 255);
    image.data[index + 2] = THREE.MathUtils.clamp(value - 3, 0, 255);
    image.data[index + 3] = 255;
  }

  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(Math.max(1, width / 64), Math.max(1, depth / 64));
  texture.anisotropy = 4;
  return texture;
}

function createFacadeTextures() {
  const palettes = [
    { base: "#354451", trim: "#658091", glow: "#ffd48a" },
    { base: "#414650", trim: "#7e657a", glow: "#a7e8ff" },
    { base: "#34494b", trim: "#79958c", glow: "#ffbd71" }
  ];

  return palettes.map((palette, paletteIndex) => {
    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = 256;
    colorCanvas.height = 512;
    const colorContext = colorCanvas.getContext("2d");
    const gradient = colorContext.createLinearGradient(0, 0, 256, 512);
    gradient.addColorStop(0, palette.trim);
    gradient.addColorStop(0.08, palette.base);
    gradient.addColorStop(1, "#202b35");
    colorContext.fillStyle = gradient;
    colorContext.fillRect(0, 0, 256, 512);

    const emissiveCanvas = document.createElement("canvas");
    emissiveCanvas.width = 256;
    emissiveCanvas.height = 512;
    const emissiveContext = emissiveCanvas.getContext("2d");
    emissiveContext.fillStyle = "#05080c";
    emissiveContext.fillRect(0, 0, 256, 512);
    let seed = 817 + paletteIndex * 131;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let row = 0; row < 12; row += 1) {
      const y = 24 + row * 39;
      colorContext.fillStyle = palette.trim;
      colorContext.fillRect(0, y - 5, 256, 3);
      for (let column = 0; column < 5; column += 1) {
        const x = 20 + column * 47;
        const lit = random() > 0.32;
        const windowColor = lit ? palette.glow : "#15212b";
        colorContext.fillStyle = "#17232d";
        colorContext.fillRect(x - 3, y - 3, 32, 25);
        colorContext.fillStyle = windowColor;
        colorContext.fillRect(x, y, 26, 19);
        if (lit) {
          emissiveContext.fillStyle = random() > 0.82 ? "#a6eaff" : "#ffd995";
          emissiveContext.fillRect(x, y, 26, 19);
        }
      }
    }

    const colorMap = new THREE.CanvasTexture(colorCanvas);
    const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
    colorMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    colorMap.anisotropy = 8;
    emissiveMap.anisotropy = 8;
    return { colorMap, emissiveMap };
  });
}

function addCityBuildings(scene, facadeTextures) {
  const materials = facadeTextures.map(({ colorMap, emissiveMap }) => new THREE.MeshStandardMaterial({
    map: colorMap,
    emissiveMap,
    emissive: 0xffc77d,
    emissiveIntensity: 0.55,
    metalness: 0.28,
    roughness: 0.48
  }));
  const capacity = 60;
  const buildings = materials.map(material => new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    material,
    capacity
  ));
  const counts = [0, 0, 0];
  const dummy = new THREE.Object3D();
  const random = createRandom(1207);

  for (let attempt = 0; attempt < 250 && counts.reduce((sum, count) => sum + count, 0) < 60; attempt += 1) {
    const width = 17 + random() * 23;
    const depth = 14 + random() * 23;
    const height = 28 + random() * 78;
    const point = findSafeDecorationLocation(random, Math.hypot(width / 2, depth / 2));
    if (!point) continue;
    const style = Math.floor(random() * materials.length);
    const building = buildings[style];
    dummy.position.set(point.x, -7 + height / 2, point.z);
    dummy.rotation.set(0, Math.round(random() * 3) * Math.PI / 2, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    building.setMatrixAt(counts[style], dummy.matrix);
    counts[style] += 1;
  }

  buildings.forEach((building, index) => {
    building.count = counts[index];
    building.instanceMatrix.needsUpdate = true;
    building.castShadow = false;
    building.receiveShadow = false;
    scene.add(building);
  });
}

function addHorizonStructures(scene) {
  if (TRACK.theme === "urban") return;
  const palettes = {
    coastal: [0xbed0c4, 0x829b91, 0xd9c38b],
    forest: [0x705543, 0x88735a, 0x596f59],
    desert: [0xc79a61, 0x9b7049, 0xd7b77d]
  };
  const materials = palettes[TRACK.theme].map(color => new THREE.MeshStandardMaterial({
    color,
    roughness: 0.88,
    flatShading: true
  }));
  const buildings = materials.map(material => new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    material,
    28
  ));
  const counts = new Array(buildings.length).fill(0);
  const dummy = new THREE.Object3D();
  const random = createRandom(5309 + TRACK.width * 7);
  for (let index = 0; index < 28; index += 1) {
    const width = 18 + random() * 32;
    const depth = 14 + random() * 24;
    const height = TRACK.theme === "desert" ? 9 + random() * 16 : 14 + random() * 25;
    const location = findSafeDecorationLocation(random, Math.hypot(width / 2, depth / 2));
    if (!location) continue;
    const materialIndex = index % buildings.length;
    dummy.position.set(location.x, -7 + height / 2, location.z);
    dummy.rotation.set(0, random() * Math.PI, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    buildings[materialIndex].setMatrixAt(counts[materialIndex], dummy.matrix);
    counts[materialIndex] += 1;
  }
  buildings.forEach((building, index) => {
    building.count = counts[index];
    building.instanceMatrix.needsUpdate = true;
    building.castShadow = false;
    building.receiveShadow = false;
    scene.add(building);
  });
}

function addRibbon(scene, samples, halfWidth, material, yLift, repeatDistance) {
  const mesh = new THREE.Mesh(
    createRibbonGeometry(samples, halfWidth, yLift, repeatDistance),
    material
  );
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);
  return mesh;
}

function addCurbs(scene) {
  const capacity = Math.ceil(TRACK.length / 5.5) * 2;
  const geometry = new THREE.BoxGeometry(6.5, 0.1, 4.2);
  const red = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xe72d3b, roughness: 0.72 }),
    capacity
  );
  const white = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xf2f1e9, roughness: 0.68 }),
    capacity
  );
  const dummy = new THREE.Object3D();
  const counts = [0, 0];

  for (let index = 2; index < trackSamples.length - 1; index += 3) {
    const sample = trackSamples[index];
    const next = trackSamples[index + 1];
    const turn = Math.abs(sample.flatTangent.x * next.flatTangent.z - sample.flatTangent.z * next.flatTangent.x);
    if (turn < 0.0012) continue;

    for (const side of [-1, 1]) {
      const colorIndex = Math.floor(sample.distanceAlong / 6.5) % 2;
      const curb = colorIndex === 0 ? red : white;
      const colorSlot = colorIndex === 0 ? 0 : 1;
      const point = sample.center.clone().addScaledVector(
        sample.normal,
        side * (TRACK.width / 2 + 2)
      );
      dummy.position.set(point.x, point.y + 0.37, point.z);
      dummy.rotation.y = -Math.atan2(sample.flatTangent.z, sample.flatTangent.x);
      dummy.updateMatrix();
      curb.setMatrixAt(counts[colorSlot], dummy.matrix);
      counts[colorSlot] += 1;
    }
  }

  [red, white].forEach((curb, index) => {
    curb.count = counts[index];
    curb.instanceMatrix.needsUpdate = true;
    curb.castShadow = true;
    curb.receiveShadow = true;
    scene.add(curb);
  });
}

function addBrakeMarks(scene) {
  const material = new THREE.MeshStandardMaterial({
    color: 0x171b1d,
    roughness: 0.98,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  const brakingRanges = [
    [0.105, 0.145], [0.19, 0.235], [0.36, 0.405],
    [0.52, 0.565], [0.69, 0.735], [0.83, 0.87]
  ];

  brakingRanges.forEach(([start, end], rangeIndex) => {
    for (const lateral of [-3.3, 3.3]) {
      const points = [];
      const steps = 42;
      for (let index = 0; index <= steps; index += 1) {
        const progress = start + (end - start) * index / steps;
        const sample = getTrackPointAt(progress);
        const point = sample.center.addScaledVector(sample.normal, lateral);
        point.y += 0.55 + rangeIndex * 0.002;
        points.push(point);
      }
      const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
      const mark = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 72, 0.2, 5, false),
        material
      );
      mark.receiveShadow = true;
      scene.add(mark);
    }
  });
}

function createBrakeSignTexture(distance) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  context.fillStyle = "#18232a";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#e10600";
  context.fillRect(0, 0, canvas.width, 18);
  context.fillStyle = "#f3f4ef";
  context.font = "900 76px Archivo, Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(distance), 126, 67);
  context.font = "800 27px Archivo, Arial, sans-serif";
  context.fillText("METROS", 128, 108);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addBrakeDistanceBoards(scene) {
  const approaches = [0.105, 0.19, 0.36, 0.52, 0.69, 0.83];
  const distances = [300, 200, 100];
  const boards = distances.map(distance => new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 3.2, 5),
    new THREE.MeshStandardMaterial({
      map: createBrakeSignTexture(distance),
      roughness: 0.62,
      metalness: 0.12
    }),
    approaches.length
  ));
  const posts = distances.map(() => new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.15, 0.19, 3.6, 6),
    new THREE.MeshStandardMaterial({ color: 0x7d898a, metalness: 0.42, roughness: 0.48 }),
    approaches.length * 2
  ));
  const dummy = new THREE.Object3D();
  const counts = distances.map(() => 0);
  const postCounts = distances.map(() => 0);

  approaches.forEach((corner, cornerIndex) => {
    const side = cornerIndex % 2 === 0 ? 1 : -1;
    distances.forEach((distance, distanceIndex) => {
      const progress = wrapProgress(corner - distance / TRACK.length);
      const point = getTrackPointAt(progress);
      const distanceAlong = progress * TRACK.length;
      const position = point.center.clone()
        .addScaledVector(point.normal, side * (TRACK.wallOffset + 8));
      if (!isBarrierSegmentSafe(position, distanceAlong, point.flatTangent, 8)) return;

      dummy.position.copy(position);
      dummy.position.y += 1.9;
      dummy.rotation.y = -Math.atan2(point.flatTangent.z, point.flatTangent.x)
        + (side > 0 ? Math.PI : 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      boards[distanceIndex].setMatrixAt(counts[distanceIndex], dummy.matrix);
      counts[distanceIndex] += 1;

      for (const along of [-1.6, 1.6]) {
        dummy.position.copy(position)
          .addScaledVector(point.flatTangent, along);
        dummy.position.y += 1.8;
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        posts[distanceIndex].setMatrixAt(postCounts[distanceIndex], dummy.matrix);
        postCounts[distanceIndex] += 1;
      }
    });
  });

  boards.forEach((mesh, index) => {
    mesh.count = counts[index];
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  });
  posts.forEach((mesh, index) => {
    mesh.count = postCounts[index];
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  });
  scene.add(...boards, ...posts);
}

function addEdgeLines(scene, samples, halfWidth, color, yLift = 0.52, lineWidth = 0.55) {
  for (const side of [-1, 1]) {
    const points = samples.map(sample => {
      const point = sample.center.clone().addScaledVector(sample.normal, side * halfWidth);
      point.y += yLift;
      return point;
    });
    const geometry = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points, false, "centripetal"),
      Math.max(100, points.length),
      lineWidth / 2,
      4,
      false
    );
    const line = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color,
      roughness: 0.65,
      emissive: color,
      emissiveIntensity: 0.08
    }));
    line.receiveShadow = true;
    scene.add(line);
  }
}

function addDashedLine(scene, samples, offset, color, width = 0.5) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const dashLength = 7;
  const gap = 7;
  const pathLength = samples[samples.length - 1].distanceAlong;
  const box = new THREE.BoxGeometry(dashLength, 0.22, width);
  const dashes = new THREE.InstancedMesh(box, material, Math.ceil(pathLength / (dashLength + gap)));
  const dummy = new THREE.Object3D();
  let count = 0;

  for (let distance = 0; distance < pathLength; distance += dashLength + gap) {
    const sampleIndex = Math.min(samples.length - 2, Math.floor(distance / pathLength * (samples.length - 1)));
    const sample = samples[sampleIndex];
    const point = sample.center.clone().addScaledVector(sample.normal, offset);
    dummy.position.set(point.x, point.y + 0.58, point.z);
    dummy.rotation.y = -Math.atan2(sample.flatTangent.z, sample.flatTangent.x);
    dummy.updateMatrix();
    dashes.setMatrixAt(count, dummy.matrix);
    count += 1;
  }

  dashes.count = count;
  dashes.instanceMatrix.needsUpdate = true;
  scene.add(dashes);
}

function addStartLine(scene) {
  const point = getTrackPointAt(0);
  const line = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.25, TRACK.width - 1),
    new THREE.MeshStandardMaterial({ color: 0xf6f6f0, roughness: 0.5 })
  );
  line.position.copy(point.center);
  line.position.y += 0.65;
  line.rotation.y = -Math.atan2(point.flatTangent.z, point.flatTangent.x);
  line.receiveShadow = true;
  scene.add(line);

  const grid = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.9, 0.2, 2.8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
    20
  );
  const dummy = new THREE.Object3D();
  let count = 0;
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 10; column += 1) {
      const position = point.center.clone()
        .addScaledVector(point.flatTangent, -8 + row * 1.2)
        .addScaledVector(point.normal, -TRACK.width / 2 + 2 + column * 3.1);
      dummy.position.set(position.x, point.center.y + 0.75, position.z);
      dummy.rotation.y = -Math.atan2(point.flatTangent.z, point.flatTangent.x);
      dummy.updateMatrix();
      grid.setMatrixAt(count, dummy.matrix);
      grid.setColorAt(count, new THREE.Color((row + column) % 2 ? 0x121619 : 0xf4f4ef));
      count += 1;
    }
  }
  grid.count = count;
  grid.instanceMatrix.needsUpdate = true;
  grid.instanceColor.needsUpdate = true;
  scene.add(grid);
}

function getTrackModelParts(model) {
  const cached = trackModelPartsCache.get(model);
  if (cached) return cached;

  model.updateMatrixWorld(true);
  const inverseRoot = model.matrixWorld.clone().invert();
  const bounds = new THREE.Box3();
  const parts = [];
  model.traverse(object => {
    if (!object.isMesh || !object.geometry) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    if (!object.geometry.boundingBox) return;

    const matrix = inverseRoot.clone().multiply(object.matrixWorld);
    const partBounds = object.geometry.boundingBox.clone().applyMatrix4(matrix);
    bounds.union(partBounds);
    parts.push({
      geometry: object.geometry,
      material: object.material,
      matrix,
      bounds: partBounds,
      name: object.name
    });
  });
  if (!parts.length || bounds.isEmpty()) return null;

  const size = bounds.getSize(new THREE.Vector3());
  const data = { parts, bounds, size };
  trackModelPartsCache.set(model, data);
  return data;
}

function addTrackModelInstances(scene, model, placements, targetSpan, alignment, modelName, options = {}) {
  if (!model || !placements.length) return false;
  const data = getTrackModelParts(model);
  if (!data) {
    console.warn(`O modelo ${modelName} não contém malhas 3D utilizáveis; será usada a versão procedural.`);
    return false;
  }

  const axis = data.size.x >= data.size.z ? "x" : "z";
  const axisSize = data.size[axis];
  if (!Number.isFinite(axisSize) || axisSize <= 0) {
    console.warn(`O modelo ${modelName} não tem dimensões válidas; será usada a versão procedural.`);
    return false;
  }
  const scale = targetSpan / axisSize;
  const scaleY = options.fitHeight && options.targetHeight && data.size.y > 0
    ? options.targetHeight / data.size.y
    : Math.max(scale, options.targetHeight && data.size.y > 0 ? options.targetHeight / data.size.y : 0);
  const center = data.bounds.getCenter(new THREE.Vector3());
  const normalize = new THREE.Matrix4().makeTranslation(
    -center.x,
    -data.bounds.min.y,
    -center.z
  );
  const dummy = new THREE.Object3D();
  const matrix = new THREE.Matrix4();

  data.parts.forEach(part => {
    const { geometry, material, matrix: partMatrix } = part;
    const instances = new THREE.InstancedMesh(geometry, material, placements.length);
    const partOffset = options.partOffset ? options.partOffset(part, data) : null;
    const offsetMatrix = partOffset
      ? new THREE.Matrix4().makeTranslation(partOffset.x || 0, partOffset.y || 0, partOffset.z || 0)
      : null;
    placements.forEach((placement, index) => {
      const angle = Math.atan2(placement.tangent.z, placement.tangent.x);
      let rotationY;
      if (axis === "x") {
        rotationY = alignment === "across" ? -angle - Math.PI / 2 : -angle;
      } else {
        rotationY = alignment === "across" ? -angle : Math.PI / 2 - angle;
      }
      if (placement.reverse) rotationY += Math.PI;

      dummy.position.copy(placement.position);
      dummy.rotation.set(0, rotationY, 0);
      if (options.fitHeight && options.targetHeight) {
        dummy.scale.set(
          axis === "x" ? scale : scaleY,
          scaleY,
          axis === "z" ? scale : scaleY
        );
      } else {
        dummy.scale.setScalar(scaleY);
      }
      dummy.updateMatrix();
      matrix.copy(dummy.matrix).multiply(normalize);
      if (offsetMatrix) matrix.multiply(offsetMatrix);
      matrix.multiply(partMatrix);
      instances.setMatrixAt(index, matrix);
    });
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingBox();
    instances.computeBoundingSphere();
    instances.castShadow = false;
    instances.receiveShadow = false;
    scene.add(instances);
  });
  return true;
}

function addStartGantry(scene) {
  const point = getTrackPointAt(0);
  const gantry = new THREE.Group();
  gantry.position.copy(point.center);
  gantry.rotation.y = -Math.atan2(point.flatTangent.z, point.flatTangent.x);
  const red = new THREE.MeshStandardMaterial({ color: 0xe9ecec, metalness: 0.35, roughness: 0.42 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x172027, metalness: 0.4, roughness: 0.4 });
  const postOffset = TRACK.wallOffset + 6;
  const housings = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.2, 7.2, 4.8),
    dark,
    5
  );
  const lights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    20
  );
  const dummy = new THREE.Object3D();

  const post = new THREE.BoxGeometry(2.4, 24, 2.4);
  const beam = new THREE.BoxGeometry(2.4, 2.8, postOffset * 2 + 10);
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(post, red);
    pillar.position.set(0, 12, side * postOffset);
    pillar.castShadow = true;
    gantry.add(pillar);
  }
  const crossbar = new THREE.Mesh(beam, dark);
  crossbar.position.set(0, 23, 0);
  crossbar.castShadow = true;
  gantry.add(crossbar);

  for (let column = 0; column < 5; column += 1) {
    const lampZ = -24 + column * 12;
    dummy.position.set(-2.6, 20, lampZ);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    housings.setMatrixAt(column, dummy.matrix);
    for (let row = 0; row < 4; row += 1) {
      const lightIndex = column * 4 + row;
      dummy.position.set(-4.85, 17 + row * 2, lampZ);
      dummy.scale.setScalar(1.05);
      dummy.updateMatrix();
      lights.setMatrixAt(lightIndex, dummy.matrix);
      lights.setColorAt(lightIndex, new THREE.Color(0x4b1118));
    }
  }
  housings.instanceMatrix.needsUpdate = true;
  lights.instanceMatrix.needsUpdate = true;
  if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
  housings.castShadow = false;
  housings.receiveShadow = false;
  lights.castShadow = false;
  lights.receiveShadow = false;
  gantry.add(housings, lights);
  scene.add(gantry);
  return lights;
}

function getStartGantryPanelPart(data) {
  if (!data) return null;
  const axis = data.size.x >= data.size.z ? "x" : "z";
  return data.parts.find(part => {
    const material = Array.isArray(part.material) ? part.material[0] : part.material;
    const label = `${part.name} ${material?.name || ""}`;
    const size = part.bounds.getSize(new THREE.Vector3());
    return /meshpart|signal|lamp|light/i.test(label)
      && size.y >= data.size.y * 0.55
      && size[axis] >= data.size[axis] * 0.55;
  }) || null;
}

function getStartGantryPanelLift(data, panel, placement, targetSpan, targetHeight) {
  if (!data || !panel) return 0;
  const axis = data.size.x >= data.size.z ? "x" : "z";
  const scale = Math.max(targetSpan / data.size[axis], targetHeight / data.size.y);
  const panelBottom = placement.position.y
    + (panel.bounds.min.y - data.bounds.min.y) * scale;
  return Math.max(0, (placement.position.y + 7 - panelBottom) / scale);
}

function getStartGantryPartOffset(part, data, panel, panelLift, scale) {
  const axis = data.size.x >= data.size.z ? "x" : "z";
  const offset = { x: 0, y: 0, z: 0 };
  const center = part.bounds.getCenter(new THREE.Vector3());
  const material = Array.isArray(part.material) ? part.material[0] : part.material;
  const label = `${part.name} ${material?.name || ""}`;
  const isPanelLamp = panel && (part === panel || (
    /redt|lamp|light|led/i.test(label)
    && part.bounds.getSize(new THREE.Vector3())[axis] >= data.size[axis] * 0.55
    && Math.abs(center[axis] - panel.bounds.getCenter(new THREE.Vector3())[axis]) < data.size[axis] * 0.15
  ));
  if (isPanelLamp) offset.y = panelLift;

  const outboardLimit = data.bounds.min[axis] + data.size[axis] * 0.3;
  if (center[axis] <= outboardLimit) {
    const outboardParts = data.parts.filter(candidate => (
      candidate.bounds.getCenter(new THREE.Vector3())[axis] <= outboardLimit
    ));
    const innerEdge = Math.max(...outboardParts.map(candidate => candidate.bounds.max[axis]));
    const modelCenter = data.bounds.getCenter(new THREE.Vector3())[axis];
    offset[axis] = Math.min(0, modelCenter - (TRACK.wallOffset + 2.5) / scale - innerEdge);
  }
  return offset;
}

function addStartGantryModelLights(scene, model, panel, placement, targetSpan, targetHeight, panelLift) {
  const data = getTrackModelParts(model);
  if (!data) return null;

  const axis = data.size.x >= data.size.z ? "x" : "z";
  const scale = Math.max(targetSpan / data.size[axis], targetHeight / data.size.y);
  const panelBounds = panel ? panel.bounds : data.bounds;
  const panelSize = panelBounds.getSize(new THREE.Vector3());
  const acrossSize = panelSize[axis];
  if (!Number.isFinite(acrossSize) || acrossSize <= 0 || panelSize.y <= 0) return null;

  const modelCenter = data.bounds.getCenter(new THREE.Vector3());
  const normalize = new THREE.Matrix4().makeTranslation(
    -modelCenter.x,
    -data.bounds.min.y,
    -modelCenter.z
  );
  const point = getTrackPointAt(0);
  const angle = Math.atan2(point.flatTangent.z, point.flatTangent.x);
  const rotationY = axis === "x" ? -angle - Math.PI / 2 : -angle;
  const rootTransform = new THREE.Object3D();
  rootTransform.position.copy(placement.position);
  rootTransform.rotation.y = rotationY;
  rootTransform.scale.setScalar(scale);
  rootTransform.updateMatrix();
  const modelTransform = rootTransform.matrix.clone().multiply(normalize);
  const radius = Math.min(panelSize.y * 0.055, acrossSize / 30) * scale;
  const forwardAxis = axis === "x" ? "z" : "x";
  const lights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    20
  );
  const dummy = new THREE.Object3D();

  for (let column = 0; column < 5; column += 1) {
    const across = panelBounds.min[axis] + acrossSize * (column + 0.5) / 5;
    for (let row = 0; row < 4; row += 1) {
      const position = new THREE.Vector3(
        panelBounds.min.x,
        panelBounds.min.y + panelSize.y * (row + 0.5) / 4 + panelLift,
        panelBounds.min.z
      );
      position[axis] = across;
      position[forwardAxis] = panelBounds.min[forwardAxis] - panelSize[forwardAxis] * 0.08;
      dummy.position.copy(position).applyMatrix4(modelTransform);
      dummy.scale.setScalar(radius);
      dummy.updateMatrix();
      const index = column * 4 + row;
      lights.setMatrixAt(index, dummy.matrix);
      lights.setColorAt(index, new THREE.Color(0x4b1118));
    }
  }

  lights.instanceMatrix.needsUpdate = true;
  if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
  lights.computeBoundingBox();
  lights.computeBoundingSphere();
  lights.castShadow = false;
  lights.receiveShadow = false;
  scene.add(lights);
  return lights;
}

function getPitBuildingPlacements() {
  const progresses = [0.955, 0.968, 0.981, 0.994, 1.007, 1.02, 1.033, 1.046];
  return progresses.map(progress => {
    const point = getPitLanePointAt((progress - PIT_LANE.start) / (PIT_LANE.end - PIT_LANE.start));
    const outward = point.normal.clone().negate();
    return {
      position: point.center.clone().addScaledVector(outward, 17),
      tangent: point.flatTangent
    };
  });
}

function addPitBuildings(scene, facadeTextures, placements = getPitBuildingPlacements()) {
  const facades = facadeTextures.map(({ colorMap, emissiveMap }) => new THREE.MeshStandardMaterial({
    map: colorMap,
    emissiveMap,
    emissive: 0xffc77d,
    emissiveIntensity: 0.8,
    metalness: 0.28,
    roughness: 0.5
  }));
  const glass = new THREE.MeshStandardMaterial({
    color: 0x173039,
    metalness: 0.2,
    roughness: 0.25,
    emissive: 0x1d5960,
    emissiveIntensity: 0.58
  });
  const garageAccent = new THREE.MeshStandardMaterial({ color: 0xc3cbd0, roughness: 0.72 });
  const structureGeometry = new THREE.BoxGeometry(20, 10, 17);
  const structures = facades.map(material => new THREE.InstancedMesh(
    structureGeometry,
    material,
    placements.length
  ));
  const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(19.2, 3.1, 0.35), glass, placements.length);
  const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(22, 0.9, 19), garageAccent, placements.length);
  const bays = new THREE.InstancedMesh(
    new THREE.BoxGeometry(9, 0.35, 0.45),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68 }),
    placements.length
  );
  const structureCounts = new Array(facades.length).fill(0);
  const dummy = new THREE.Object3D();

  const setGarageInstance = (mesh, count, base, rotation, localPosition) => {
    const worldOffset = localPosition.clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation);
    dummy.position.copy(base).add(worldOffset);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(count, dummy.matrix);
  };

  placements.forEach(({ position: base, tangent }, index) => {
    const rotation = -Math.atan2(tangent.z, tangent.x);
    const style = index % facades.length;
    setGarageInstance(structures[style], structureCounts[style], base, rotation, new THREE.Vector3(0, 5, 0));
    structureCounts[style] += 1;
    setGarageInstance(windows, index, base, rotation, new THREE.Vector3(0, 6.7, 8.7));
    setGarageInstance(roofs, index, base, rotation, new THREE.Vector3(0, 10.4, 0));
    setGarageInstance(bays, index, base, rotation, new THREE.Vector3(0, 1.3, 8.95));
    bays.setColorAt(index, new THREE.Color([0xe8c335, 0xb94f42, 0x4aa5b3, 0xdadfe2][index % 4]));
  });

  structures.forEach((mesh, index) => {
    mesh.count = structureCounts[index];
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
  });
  [windows, roofs, bays].forEach(mesh => {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  });
  bays.instanceColor.needsUpdate = true;
  scene.add(windows, roofs, bays);
}

function getPitLanePointAt(progress) {
  const t = THREE.MathUtils.clamp(progress, 0, 1);
  const center = pitLaneCurve.getPointAt(t);
  const tangent = pitLaneCurve.getTangentAt(t);
  const flatTangent = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
  return {
    center,
    flatTangent,
    normal: new THREE.Vector3(-flatTangent.z, 0, flatTangent.x)
  };
}

function getGrandstandLocations() {
  const locations = [];
  const standOffset = TRACK.wallOffset + TRACK.width * 1.45 + 36;
  const progresses = [0.035, 0.27, 0.51, 0.73];
  progresses.forEach((progress, index) => {
    const point = getTrackPointAt(progress);
    const side = index % 2 === 0 ? 1 : -1;
    const position = point.center.clone().addScaledVector(point.normal, side * standOffset);
    if (!isDecorationPositionSafe(position.x, position.z, 76)) return;
    locations.push({
      position,
      tangent: point.flatTangent,
      normal: point.normal,
      side
    });
  });
  return locations;
}

function addGrandstands(scene, includeStructures = true, locations = getGrandstandLocations()) {
  if (!locations.length) return null;

  const supports = includeStructures
    ? new THREE.InstancedMesh(
      new THREE.BoxGeometry(138, 5, 44),
      new THREE.MeshStandardMaterial({ color: 0x39464d, roughness: 0.84 }),
      locations.length
    )
    : null;
  const roofs = includeStructures
    ? new THREE.InstancedMesh(
      new THREE.BoxGeometry(144, 2.5, 48),
      new THREE.MeshStandardMaterial({ color: 0x202c33, metalness: 0.32, roughness: 0.5 }),
      locations.length
    )
    : null;
  const bodyGeometry = new THREE.CapsuleGeometry(0.38, 0.82, 2, 5);
  const headGeometry = new THREE.SphereGeometry(0.34, 6, 5);
  const bodyInstances = new THREE.InstancedMesh(
    bodyGeometry,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74 }),
    locations.length * 6 * 18
  );
  const headInstances = new THREE.InstancedMesh(
    headGeometry,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }),
    locations.length * 6 * 18
  );
  const dummy = new THREE.Object3D();
  const crowdColors = [0xf04b55, 0xf2bd3d, 0x45b7a5, 0x4f87d8, 0xf1eee4, 0xa664c7];
  let crowdCount = 0;

  locations.forEach(({ position, tangent, normal, side }, standIndex) => {
    const rotation = -Math.atan2(tangent.z, tangent.x);
    if (supports) {
      dummy.position.set(position.x, -4.5, position.z);
      dummy.rotation.set(0, rotation, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      supports.setMatrixAt(standIndex, dummy.matrix);
      dummy.position.y = 21;
      dummy.updateMatrix();
      roofs.setMatrixAt(standIndex, dummy.matrix);
    }

    for (let row = 0; row < 6; row += 1) {
      for (let column = 0; column < 18; column += 1) {
        const along = (column - 8.5) * 6.5;
        const across = side * (13 + row * 2.2);
        const base = position.clone()
          .addScaledVector(tangent, along)
          .addScaledVector(normal, across);
        const color = new THREE.Color(crowdColors[(row * 5 + column * 7 + standIndex) % crowdColors.length]);
        dummy.position.set(base.x, -1.8 + row * 2.7, base.z);
        dummy.rotation.set(0, rotation, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodyInstances.setMatrixAt(crowdCount, dummy.matrix);
        bodyInstances.setColorAt(crowdCount, color);
        dummy.position.y += 1.15;
        dummy.scale.set(0.82, 0.82, 0.82);
        dummy.updateMatrix();
        headInstances.setMatrixAt(crowdCount, dummy.matrix);
        headInstances.setColorAt(crowdCount, color);
        crowdCount += 1;
      }
    }
  });

  if (supports) supports.instanceMatrix.needsUpdate = true;
  if (roofs) roofs.instanceMatrix.needsUpdate = true;
  bodyInstances.count = crowdCount;
  headInstances.count = crowdCount;
  bodyInstances.instanceMatrix.needsUpdate = true;
  headInstances.instanceMatrix.needsUpdate = true;
  bodyInstances.instanceColor.needsUpdate = true;
  headInstances.instanceColor.needsUpdate = true;
  [supports, roofs, bodyInstances, headInstances]
    .filter(Boolean)
    .forEach(mesh => scene.add(mesh));
  return supports;
}

function addPaddock(scene) {
  const count = 22;
  const tents = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
    count
  );
  const trucks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.16, roughness: 0.54 }),
    count
  );
  const dummy = new THREE.Object3D();
  const random = createRandom(961 + TRACK.id.length * 17);
  const palettes = {
    coastal: [0x1f8f95, 0xf0a33b, 0xe9ece8],
    forest: [0x38734a, 0xe0b342, 0xe9ece8],
    desert: [0xb34d34, 0xd5a64f, 0xe9ece8],
    urban: [0x485acb, 0xd34563, 0xe9ece8]
  };
  let tentCount = 0;
  let truckCount = 0;

  for (let index = 0; index < count; index += 1) {
    const pitPoint = getPitLanePointAt(0.28 + random() * 0.44);
    const paddockOffset = PIT_LANE.width / 2 + TRACK.width * 1.45 + 24;
    const preferred = pitPoint.center.clone()
      .addScaledVector(pitPoint.normal, -paddockOffset)
      .addScaledVector(pitPoint.flatTangent, (random() - 0.5) * 28);
    const location = isDecorationPositionSafe(preferred.x, preferred.z, 12)
      ? { x: preferred.x, z: preferred.z }
      : findSafeDecorationLocation(random, 12);
    if (!location) continue;
    const rotation = random() * Math.PI * 2;
    dummy.position.set(location.x, -3.2, location.z);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(18, 7, 12);
    dummy.updateMatrix();
    tents.setMatrixAt(tentCount, dummy.matrix);
    tents.setColorAt(tentCount, new THREE.Color(palettes[TRACK.theme][index % 3]));
    tentCount += 1;

    if (index % 2 === 0) {
      const truckX = location.x + Math.cos(rotation) * 18;
      const truckZ = location.z + Math.sin(rotation) * 18;
      if (isDecorationPositionSafe(truckX, truckZ, 14)) {
        dummy.position.set(truckX, -4.8, truckZ);
        dummy.scale.set(22, 4.5, 6);
        dummy.updateMatrix();
        trucks.setMatrixAt(truckCount, dummy.matrix);
        trucks.setColorAt(truckCount, new THREE.Color(index % 4 === 0 ? 0xeee9db : 0x65727c));
        truckCount += 1;
      }
    }
  }
  tents.count = tentCount;
  trucks.count = truckCount;
  tents.instanceMatrix.needsUpdate = true;
  trucks.instanceMatrix.needsUpdate = true;
  if (tents.instanceColor) tents.instanceColor.needsUpdate = true;
  if (trucks.instanceColor) trucks.instanceColor.needsUpdate = true;
  scene.add(tents, trucks);
}

function addSponsorBoards(scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext("2d");
  context.fillStyle = "#18252c";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#f4f3e8";
  context.font = "900 76px Arial";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("APEX · TURBO · VOLTA", 256, 91);
  context.fillStyle = "#32e3b2";
  context.fillRect(40, 151, 432, 12);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const boards = new THREE.InstancedMesh(
    new THREE.BoxGeometry(18, 6, 0.8),
    new THREE.MeshStandardMaterial({ map: texture, emissive: 0x18322e, emissiveIntensity: 0.22, roughness: 0.58 }),
    28
  );
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.45, 0.45, 5.5, 6),
    new THREE.MeshStandardMaterial({ color: 0xb9c3c4, metalness: 0.42, roughness: 0.48 }),
    56
  );
  const dummy = new THREE.Object3D();
  const random = createRandom(4127 + TRACK.width * 13);
  let boardCount = 0;
  let postCount = 0;
  for (let index = 0; index < 28; index += 1) {
    const location = findSafeDecorationLocation(random, 12);
    if (!location) continue;
    const rotation = random() * Math.PI * 2;
    dummy.position.set(location.x, -1.8, location.z);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    boards.setMatrixAt(boardCount, dummy.matrix);
    const color = new THREE.Color().setHSL((index * 0.127) % 1, 0.64, 0.55);
    boards.setColorAt(boardCount, color);
    boardCount += 1;
    for (const side of [-1, 1]) {
      const postX = location.x + Math.cos(rotation) * side * 7.2;
      const postZ = location.z + Math.sin(rotation) * side * 7.2;
      dummy.position.set(postX, -4.2, postZ);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      posts.setMatrixAt(postCount, dummy.matrix);
      postCount += 1;
    }
  }
  boards.count = boardCount;
  posts.count = postCount;
  boards.instanceMatrix.needsUpdate = true;
  posts.instanceMatrix.needsUpdate = true;
  if (boards.instanceColor) boards.instanceColor.needsUpdate = true;
  scene.add(boards, posts);
}

function addAnimatedFlags(scene) {
  const poleGeometry = new THREE.CylinderGeometry(0.18, 0.28, 8, 5);
  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0xd7ddda, metalness: 0.48, roughness: 0.42 });
  const flagGeometry = new THREE.PlaneGeometry(5.5, 2.8);
  const colors = {
    coastal: [0x27c6bd, 0xf3b84c, 0xf2f0e5],
    forest: [0x52a55a, 0xf2ce54, 0xf5f2e8],
    desert: [0xe46b3c, 0xe7be55, 0xf2ebdc],
    urban: [0x5678e8, 0xd95068, 0xf1f0e9]
  };
  const random = createRandom(843 + TRACK.width);
  for (let index = 0; index < 12; index += 1) {
    const location = findSafeDecorationLocation(random, 5);
    if (!location) continue;
    const flag = new THREE.Group();
    flag.position.set(location.x, -3, location.z);
    const pole = new THREE.Mesh(poleGeometry, poleMaterial);
    pole.position.y = -1;
    flag.add(pole);
    const clothPivot = new THREE.Group();
    clothPivot.position.set(0, 2.1, 0);
    const cloth = new THREE.Mesh(
      flagGeometry,
      new THREE.MeshStandardMaterial({
        color: colors[TRACK.theme][index % colors[TRACK.theme].length],
        side: THREE.DoubleSide,
        roughness: 0.82
      })
    );
    cloth.position.set(2.4, 0, 0);
    clothPivot.add(cloth);
    flag.add(clothPivot);
    scene.add(flag);
    animatedFlags.push({ pivot: clothPivot, phase: index * 0.8 });
  }
}

function createCircuitBannerTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  context.fillStyle = "#18252c";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#e10600";
  context.fillRect(0, 0, canvas.width, 22);
  context.fillStyle = "#32e3b2";
  context.fillRect(0, 226, canvas.width, 30);
  context.fillStyle = "#f4f3e8";
  context.font = `900 ${Math.min(86, 760 / Math.max(1, TRACK.name.length))}px Archivo, Arial, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(TRACK.name.toUpperCase(), 512, 112);
  context.font = "800 26px Archivo, Arial, sans-serif";
  context.fillText("PISTA ABERTA · MOTORSPORT", 512, 178);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addPedestrianBridges(scene) {
  const banner = createCircuitBannerTexture();
  const bridges = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 2.4, 10),
    new THREE.MeshStandardMaterial({
      map: banner,
      emissive: 0x18322e,
      emissiveIntensity: 0.16,
      metalness: 0.22,
      roughness: 0.56
    }),
    3
  );
  const supports = new THREE.InstancedMesh(
    new THREE.BoxGeometry(5, 25, 5),
    new THREE.MeshStandardMaterial({ color: 0x59666a, metalness: 0.22, roughness: 0.62 }),
    6
  );
  const dummy = new THREE.Object3D();
  const placementProgresses = [0.21, 0.46, 0.69];
  let bridgeCount = 0;
  let supportCount = 0;
  const clearance = TRACK.width / 2 + TRACK.width * 1.45 + 22;
  placementProgresses.forEach(progress => {
    const point = getTrackPointAt(progress);
    const sideDistance = clearance + 8;
    const firstSupport = point.center.clone().addScaledVector(point.normal, sideDistance);
    const secondSupport = point.center.clone().addScaledVector(point.normal, -sideDistance);
    if (!isDecorationPositionSafe(firstSupport.x, firstSupport.z, 3)
        || !isDecorationPositionSafe(secondSupport.x, secondSupport.z, 3)) return;

    const rotation = -Math.atan2(point.normal.z, point.normal.x);
    dummy.position.set(point.center.x, 25, point.center.z);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(sideDistance * 2 + 10, 1, 1);
    dummy.updateMatrix();
    bridges.setMatrixAt(bridgeCount, dummy.matrix);
    bridgeCount += 1;

    [firstSupport, secondSupport].forEach(position => {
      dummy.position.set(position.x, 9, position.z);
      dummy.rotation.set(0, rotation, 0);
      dummy.scale.set(1, 1.3, 1);
      dummy.updateMatrix();
      supports.setMatrixAt(supportCount, dummy.matrix);
      supportCount += 1;
    });
  });
  bridges.count = bridgeCount;
  supports.count = supportCount;
  bridges.instanceMatrix.needsUpdate = true;
  supports.instanceMatrix.needsUpdate = true;
  scene.add(bridges, supports);
}

export function updateTrackDecorations(time) {
  animatedFlags.forEach(({ pivot, phase }) => {
    pivot.rotation.z = Math.sin(time * 2.4 + phase) * 0.11;
  });
}

function addCurvedLightPoles(scene) {
  const steel = new THREE.MeshStandardMaterial({
    color: 0x53636b,
    metalness: 0.72,
    roughness: 0.28
  });
  const lampMaterial = new THREE.MeshStandardMaterial({
    color: 0xf7f0d7,
    emissive: 0xffd989,
    emissiveIntensity: 2.2,
    metalness: 0.08,
    roughness: 0.22
  });
  const locations = [0.035, 0.095, 0.16, 0.23, 0.3, 0.37, 0.44, 0.51, 0.58, 0.65, 0.72, 0.79, 0.86, 0.93];
  const poleGeometry = new THREE.CylinderGeometry(0.42, 0.68, 15, 7);
  poleGeometry.translate(0, 7.5, 0);
  const armPoints = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 7, 0),
    new THREE.Vector3(0, 12.5, 0),
    new THREE.Vector3(0, 15, 4),
    new THREE.Vector3(0, 14, 18)
  ];
  const armGeometry = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(armPoints),
    28,
    0.34,
    7,
    false
  );
  const lampGeometry = new THREE.BoxGeometry(3.2, 0.65, 1.8);
  lampGeometry.translate(0, 14, 18);
  const poles = new THREE.InstancedMesh(poleGeometry, steel, locations.length);
  const arms = new THREE.InstancedMesh(armGeometry, steel, locations.length);
  const lamps = new THREE.InstancedMesh(lampGeometry, lampMaterial, locations.length);
  const dummy = new THREE.Object3D();
  let count = 0;
  const poleOffset = TRACK.wallOffset + TRACK.width * 1.45 + 26;
  locations.forEach((progress, index) => {
    const sample = getTrackPointAt(progress);
    const side = index % 2 === 0 ? 1 : -1;
    const polePosition = sample.center.clone().addScaledVector(
      sample.normal,
      side * poleOffset
    );
    if (!isDecorationPositionSafe(polePosition.x, polePosition.z, 18)) return;
    const tangentRotation = -Math.atan2(sample.flatTangent.z, sample.flatTangent.x);
    dummy.position.set(polePosition.x, -7, polePosition.z);
    dummy.rotation.set(0, tangentRotation + (side > 0 ? Math.PI : 0), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(count, dummy.matrix);
    arms.setMatrixAt(count, dummy.matrix);
    lamps.setMatrixAt(count, dummy.matrix);
    count += 1;
  });

  [poles, arms, lamps].forEach(instances => {
    instances.count = count;
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingBox();
    instances.computeBoundingSphere();
    instances.castShadow = false;
    instances.receiveShadow = false;
    scene.add(instances);
  });
}

function getBarrierSegmentCount() {
  return Math.max(28, Math.ceil(TRACK.length / BARRIER_SEGMENT_SPACING));
}

function getBarrierDimensions() {
  const data = trackModels.barrier ? getTrackModelParts(trackModels.barrier) : null;
  if (!data || !Number.isFinite(data.size.y) || data.size.y <= 0) {
    return {
      height: FALLBACK_BARRIER_HEIGHT * BARRIER_SCALE_FACTOR,
      halfThickness: FALLBACK_BARRIER_HALF_THICKNESS * BARRIER_SCALE_FACTOR
    };
  }
  const alongAxis = data.size.x >= data.size.z ? "x" : "z";
  const thicknessAxis = alongAxis === "x" ? "z" : "x";
  const referenceSegmentCount = Math.max(28, Math.ceil(TRACK.length / BARRIER_REFERENCE_SPACING));
  const referenceSpacing = TRACK.length / referenceSegmentCount;
  const scale = referenceSpacing * BARRIER_SPAN_FACTOR * BARRIER_SCALE_FACTOR
    / data.size[alongAxis];
  const height = data.size.y * scale;
  const halfThickness = data.size[thicknessAxis] * scale / 2;
  if (!Number.isFinite(scale) || scale <= 0
      || !Number.isFinite(height) || height <= 0
      || !Number.isFinite(halfThickness) || halfThickness <= 0) {
    return {
      height: FALLBACK_BARRIER_HEIGHT * BARRIER_SCALE_FACTOR,
      halfThickness: FALLBACK_BARRIER_HALF_THICKNESS * BARRIER_SCALE_FACTOR
    };
  }
  return { height, halfThickness };
}

function isBarrierSegmentSafe(position, distanceAlong, tangent, spacing, halfThickness) {
  const clearance = TRACK.width / 2 + halfThickness + 0.75;
  const clearanceSquared = clearance * clearance;
  const halfSpanFraction = BARRIER_SPAN_FACTOR / 2;
  const localArcExclusion = spacing * (halfSpanFraction + 0.08);

  for (const probeFraction of [
    -halfSpanFraction,
    -halfSpanFraction / 2,
    0,
    halfSpanFraction / 2,
    halfSpanFraction
  ]) {
    const probeOffset = spacing * probeFraction;
    const probe = position.clone().addScaledVector(tangent, probeOffset);
    const targetDistance = ((distanceAlong + probeOffset + TRACK.length) % TRACK.length);
    for (const sample of trackSamples) {
      let arcDistance = Math.abs(sample.distanceAlong - targetDistance);
      arcDistance = Math.min(arcDistance, TRACK.length - arcDistance);
      if (arcDistance <= localArcExclusion) continue;

      const dx = sample.center.x - probe.x;
      const dz = sample.center.z - probe.z;
      if (dx * dx + dz * dz < clearanceSquared) return false;
    }
  }
  return true;
}

function getBarrierPlacements() {
  const segmentCount = getBarrierSegmentCount();
  const spacing = TRACK.length / segmentCount;
  const { height, halfThickness } = getBarrierDimensions();
  const placements = [];

  for (let index = 0; index < segmentCount; index += 1) {
    const distanceAlong = index * spacing;
    const point = getTrackPointAt(distanceAlong / TRACK.length);
    for (const side of [-1, 1]) {
      const pitOpening = side < 0 && (
        point.progress >= PIT_LANE.entryWindowStart - 0.01
        && point.progress <= PIT_LANE.entryWindowEnd + 0.01
        || point.progress >= PIT_LANE.exitWindowStart - 0.01
        && point.progress <= PIT_LANE.exitWindowEnd + 0.01
      );
      if (pitOpening) continue;

      const position = point.center.clone()
        .addScaledVector(point.normal, side * TRACK.wallOffset);
      if (!isBarrierSegmentSafe(position, distanceAlong, point.flatTangent, spacing, halfThickness)) continue;
      position.y += 0.32;
      placements.push({
        position,
        tangent: point.flatTangent,
        normal: point.normal,
        side
      });
    }
  }
  return { placements, spacing, height, halfThickness };
}

function createConcreteBarrierTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext("2d");
  const noise = context.createImageData(canvas.width, canvas.height);
  const random = createRandom(8841);
  for (let index = 0; index < noise.data.length; index += 4) {
    const shade = 118 + Math.floor(random() * 38);
    noise.data[index] = shade;
    noise.data[index + 1] = shade + 2;
    noise.data[index + 2] = shade + 1;
    noise.data[index + 3] = 255;
  }
  context.putImageData(noise, 0, 0);
  context.fillStyle = "rgba(35, 44, 49, .72)";
  context.fillRect(0, 43, canvas.width, 3);
  context.fillRect(0, 145, canvas.width, 3);
  context.fillStyle = "#18252c";
  context.fillRect(0, 69, canvas.width, 49);
  context.fillStyle = "#e10600";
  context.fillRect(0, 66, canvas.width, 6);
  context.fillStyle = "#32e3b2";
  context.fillRect(0, 115, canvas.width, 5);
  context.fillStyle = "#f4f3e8";
  context.font = "900 29px Archivo, Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(`${TRACK.name.toUpperCase()} · PISTA ABERTA`, 256, 94);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(3, 1);
  return texture;
}

function addBarrierDetails(scene, placements, spacing, hasBarrierModel) {
  if (!placements.length) return;

  if (hasBarrierModel) {
    const banners = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1.15, 0.22),
      new THREE.MeshStandardMaterial({
        map: createCircuitBannerTexture(),
        roughness: 0.62,
        metalness: 0.12
      }),
      placements.length
    );
    const bannerDummy = new THREE.Object3D();
    placements.forEach((placement, index) => {
      bannerDummy.position.copy(placement.position)
        .addScaledVector(placement.normal, -placement.side * 0.98);
      bannerDummy.position.y += 3.2;
      bannerDummy.rotation.y = -Math.atan2(placement.tangent.z, placement.tangent.x)
        + (placement.side > 0 ? Math.PI : 0);
      bannerDummy.scale.set(spacing * 1.04, 1, 1);
      bannerDummy.updateMatrix();
      banners.setMatrixAt(index, bannerDummy.matrix);
    });
    banners.instanceMatrix.needsUpdate = true;
    banners.computeBoundingBox();
    banners.computeBoundingSphere();
    scene.add(banners);
  }

  const fence = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 4, 8, 2),
    new THREE.MeshBasicMaterial({
      color: 0x879597,
      transparent: true,
      opacity: 0.58,
      wireframe: true,
      side: THREE.DoubleSide
    }),
    placements.length
  );
  const railGeometry = new THREE.BoxGeometry(1, 0.2, 0.2);
  const rails = new THREE.InstancedMesh(
    railGeometry,
    new THREE.MeshStandardMaterial({ color: 0x879597, metalness: 0.58, roughness: 0.42 }),
    placements.length * 2
  );
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.13, 4.1, 5),
    new THREE.MeshStandardMaterial({ color: 0x707d80, metalness: 0.6, roughness: 0.4 }),
    placements.length * 3
  );
  const dummy = new THREE.Object3D();
  let railCount = 0;
  let postCount = 0;
  placements.forEach((placement, index) => {
    const rotation = -Math.atan2(placement.tangent.z, placement.tangent.x);
    dummy.position.copy(placement.position);
    dummy.position.y += 7.35;
    dummy.rotation.y = rotation;
    dummy.scale.set(spacing * 1.04, 1, 1);
    dummy.updateMatrix();
    fence.setMatrixAt(index, dummy.matrix);

    for (const offset of [-0.38, 0, 0.38]) {
      dummy.position.copy(placement.position)
        .addScaledVector(placement.tangent, spacing * offset);
      dummy.position.y += 7.35;
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(postCount, dummy.matrix);
      postCount += 1;
    }
    for (const height of [5.45, 9.25]) {
      dummy.position.copy(placement.position);
      dummy.position.y += height;
      dummy.rotation.y = rotation;
      dummy.scale.set(spacing * 1.04, 1, 1);
      dummy.updateMatrix();
      rails.setMatrixAt(railCount, dummy.matrix);
      railCount += 1;
    }
  });
  fence.instanceMatrix.needsUpdate = true;
  rails.count = railCount;
  rails.instanceMatrix.needsUpdate = true;
  posts.count = postCount;
  posts.instanceMatrix.needsUpdate = true;
  fence.computeBoundingBox();
  fence.computeBoundingSphere();
  rails.computeBoundingBox();
  rails.computeBoundingSphere();
  posts.computeBoundingBox();
  posts.computeBoundingSphere();
  scene.add(fence, rails, posts);
}

function addBarriers(scene) {
  const { placements, spacing, height, halfThickness } = getBarrierPlacements();
  const barrierSpan = spacing * BARRIER_SPAN_FACTOR;
  const halfSpan = barrierSpan / 2;
  barrierCollisionSegments = placements.map(placement => {
    const startX = placement.position.x - placement.tangent.x * halfSpan;
    const startZ = placement.position.z - placement.tangent.z * halfSpan;
    const endX = placement.position.x + placement.tangent.x * halfSpan;
    const endZ = placement.position.z + placement.tangent.z * halfSpan;
    return {
      startX,
      startZ,
      endX,
      endZ,
      minX: Math.min(startX, endX),
      maxX: Math.max(startX, endX),
      minZ: Math.min(startZ, endZ),
      maxZ: Math.max(startZ, endZ),
      halfThickness,
      baseY: placement.position.y,
      height,
      inwardX: -placement.normal.x * placement.side,
      inwardZ: -placement.normal.z * placement.side
    };
  });
  if (!placements.length) return;
  const hasBarrierModel = addTrackModelInstances(
    trackModelGroup,
    trackModels.barrier,
    placements,
    barrierSpan,
    "along",
    "barrier.glb",
    { fitHeight: true, targetHeight: height }
  );

  if (!hasBarrierModel) {
    const barriers = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, height, halfThickness * 2),
      new THREE.MeshStandardMaterial({
        map: createConcreteBarrierTexture(),
        metalness: 0.12,
        roughness: 0.88
      }),
      placements.length
    );
    const dummy = new THREE.Object3D();
    placements.forEach((placement, index) => {
      dummy.position.copy(placement.position);
      dummy.position.y += height / 2;
      dummy.rotation.y = -Math.atan2(placement.tangent.z, placement.tangent.x);
      dummy.scale.set(barrierSpan, 1, 1);
      dummy.updateMatrix();
      barriers.setMatrixAt(index, dummy.matrix);
    });
    barriers.instanceMatrix.needsUpdate = true;
    barriers.computeBoundingBox();
    barriers.computeBoundingSphere();
    barriers.castShadow = false;
    barriers.receiveShadow = false;
    scene.add(barriers);
  }

  addBarrierDetails(scene, placements, spacing, hasBarrierModel);
}

function addPitLaneWalls(scene) {
  const segmentCount = 52;
  const walls = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 4.5, 1.4),
    new THREE.MeshStandardMaterial({ color: 0x7d898a, metalness: 0.18, roughness: 0.64 }),
    segmentCount * 2
  );
  const dummy = new THREE.Object3D();
  const spacing = PIT_LANE.length * 0.86 / segmentCount;
  let count = 0;
  for (let index = 0; index < segmentCount; index += 1) {
    const progress = 0.07 + 0.86 * index / (segmentCount - 1);
    const point = getPitLanePointAt(progress);
    for (const side of [-1, 1]) {
      dummy.position.copy(point.center)
        .addScaledVector(point.normal, side * (PIT_LANE.width / 2 + 2));
      dummy.position.y += 2.25;
      dummy.rotation.set(0, -Math.atan2(point.flatTangent.z, point.flatTangent.x), 0);
      dummy.scale.set(spacing, 1, 1);
      dummy.updateMatrix();
      walls.setMatrixAt(count, dummy.matrix);
      count += 1;
    }
  }
  walls.count = count;
  walls.instanceMatrix.needsUpdate = true;
  walls.computeBoundingBox();
  walls.computeBoundingSphere();
  walls.castShadow = false;
  walls.receiveShadow = false;
  scene.add(walls);
}

function getTreePlacements(treeCount) {
  const random = createRandom(193 + TRACK.width * 3);
  const placements = [];
  for (let index = 0; index < treeCount; index += 1) {
    const point = getTrackPointAt((index + 0.5) / treeCount);
    const side = index % 2 === 0 ? -1 : 1;
    const offset = TRACK.wallOffset + TRACK.width / 2 + 26 + random() * 30;
    const position = point.center.clone().addScaledVector(point.normal, side * offset);
    if (!isDecorationPositionSafe(position.x, position.z, 10)) continue;
    position.y = -7;
    const angle = random() * Math.PI * 2;
    placements.push({
      position,
      tangent: new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
    });
  }
  return placements;
}

function addTrees(scene) {
  const treeCount = TRACK.theme === "forest" || TRACK.theme === "coastal" ? 72 : 44;
  const placements = getTreePlacements(treeCount);
  if (addTrackModelInstances(
    trackModelGroup,
    trackModels.tree,
    placements,
    18,
    "along",
    "tree.glb",
    { targetHeight: 22 }
  )) return;
  if (!placements.length) return;

  const fallback = new THREE.Group();
  const placementCount = placements.length;
  const treeMaterials = {
    coastal: { trunk: 0x71523a, canopy: 0x328158, highlight: 0x59a86a, broad: true },
    forest: { trunk: 0x5d422f, canopy: 0x365d3d, highlight: 0x4e7548, broad: false },
    desert: { trunk: 0x735638, canopy: 0x587044, highlight: 0x7d8b53, broad: false },
    urban: { trunk: 0x594638, canopy: 0x3c7655, highlight: 0x5c9562, broad: true }
  }[TRACK.theme];
  const trunkGeometry = new THREE.CylinderGeometry(1.1, 1.8, 11, 5);
  const canopyGeometry = treeMaterials.broad
    ? new THREE.SphereGeometry(8, 7, 5)
    : new THREE.ConeGeometry(8, 20, 6);
  const trunkMesh = new THREE.InstancedMesh(
    trunkGeometry,
    new THREE.MeshStandardMaterial({ color: treeMaterials.trunk, roughness: 1 }),
    placementCount
  );
  const canopyMesh = new THREE.InstancedMesh(
    canopyGeometry,
    new THREE.MeshStandardMaterial({ color: treeMaterials.canopy, roughness: 1 }),
    placementCount
  );
  const lightCanopy = new THREE.InstancedMesh(
    treeMaterials.broad ? new THREE.SphereGeometry(5.5, 6, 4) : new THREE.ConeGeometry(5.5, 13, 5),
    new THREE.MeshStandardMaterial({ color: treeMaterials.highlight, roughness: 1 }),
    placementCount
  );
  const dummy = new THREE.Object3D();
  const random = createRandom(193 + TRACK.width * 3);
  placements.forEach(({ position }, index) => {
    const heightScale = 0.72 + random() * 0.75;
    const rotation = random() * Math.PI * 2;
    dummy.position.set(position.x, -7 + 5.5 * heightScale, position.z);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(heightScale, heightScale, heightScale);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(index, dummy.matrix);
    dummy.position.y += 8 * heightScale;
    dummy.scale.set(heightScale, heightScale, heightScale);
    dummy.updateMatrix();
    canopyMesh.setMatrixAt(index, dummy.matrix);
    dummy.position.y += 6 * heightScale;
    dummy.scale.set(heightScale * 0.72, heightScale * 0.7, heightScale * 0.72);
    dummy.updateMatrix();
    lightCanopy.setMatrixAt(index, dummy.matrix);
    canopyMesh.setColorAt(index, new THREE.Color().setHSL(0.29 + random() * 0.06, 0.42, 0.2 + random() * 0.1));
    lightCanopy.setColorAt(index, new THREE.Color().setHSL(0.27 + random() * 0.07, 0.48, 0.25 + random() * 0.12));
  });

  for (const mesh of [trunkMesh, canopyMesh, lightCanopy]) {
    mesh.count = placementCount;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    fallback.add(mesh);
  }
  scene.add(fallback);
  return fallback;
}

function addHills(scene) {
  const palettes = {
    coastal: [0x294b37, 0x365940, 0x49654a],
    forest: [0x203f32, 0x315b40, 0x46704b],
    desert: [0x80613c, 0xa57a49, 0xc0945b],
    urban: [0x35434d, 0x4d5b62, 0x667277]
  };
  const materials = palettes[TRACK.theme].map(color => new THREE.MeshStandardMaterial({
    color,
    roughness: 1,
    flatShading: true
  }));
  const random = createRandom(2731 + TRACK.width * 5);
  const hillMeshes = materials.map(material => new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 2, 7, 2),
    material,
    8
  ));
  const dummy = new THREE.Object3D();
  const counts = new Array(hillMeshes.length).fill(0);
  for (let index = 0; index < 8; index += 1) {
    const width = 70 + random() * 90;
    const depth = 60 + random() * 100;
    const height = 32 + random() * 48;
    const location = findSafeDecorationLocation(random, Math.hypot(width, depth));
    if (!location) continue;
    const materialIndex = index % hillMeshes.length;
    dummy.position.set(location.x, height - 6, location.z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    hillMeshes[materialIndex].setMatrixAt(counts[materialIndex], dummy.matrix);
    counts[materialIndex] += 1;
  }
  hillMeshes.forEach((mesh, index) => {
    mesh.count = counts[index];
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
  });
}

function addPitSpeedSign(scene) {
  const position = getPitLanePointAt(0.08);
  const sign = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 11, 6),
    new THREE.MeshStandardMaterial({ color: 0xd2d8d8, metalness: 0.3, roughness: 0.5 })
  );
  post.position.y = 5.5;
  sign.add(post);

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(12, 6, 0.8),
    new THREE.MeshStandardMaterial({
      color: 0x183f34,
      emissive: 0x0a201a,
      emissiveIntensity: 0.4,
      roughness: 0.65
    })
  );
  board.position.set(0, 10, 0);
  sign.add(board);

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  context.fillStyle = "#173b30";
  context.fillRect(0, 0, 256, 128);
  context.fillStyle = "#f4f4e8";
  context.font = "bold 62px Arial";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(TRACK.pitSpeedLimit), 128, 45);
  context.font = "bold 28px Arial";
  context.fillText("PIT LIMIT", 128, 96);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 5.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), side: THREE.DoubleSide })
  );
  face.position.set(0, 10, 0.47);
  sign.add(face);
  sign.position.copy(position.center)
    .addScaledVector(position.normal, -(PIT_LANE.width / 2 + 4));
  sign.rotation.y = Math.atan2(position.flatTangent.z, position.flatTangent.x);
  sign.position.y += 0.2;
  scene.add(sign);
}

function addDrsZone(scene) {
  TRACK.drsZones.forEach(([start, end]) => {
    const samples = [];
    const count = 120;
    for (let index = 0; index <= count; index += 1) {
      const progress = start + (end - start) * index / count;
      const position = getTrackPointAt(progress);
      const center = position.center.clone().addScaledVector(position.normal, TRACK.width / 2 - 2.5);
      samples.push({
        center,
        normal: position.normal,
        distanceAlong: index * TRACK.length / count
      });
    }
    const zone = new THREE.Mesh(
      createRibbonGeometry(samples, 0.7, 0.64, 32),
      new THREE.MeshStandardMaterial({
        color: 0x43f48c,
        emissive: 0x12b86a,
        emissiveIntensity: 0.55,
        roughness: 0.4
      })
    );
    scene.add(zone);

    const marker = getTrackPointAt(start);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.5, 3.5),
      new THREE.MeshStandardMaterial({ color: 0x55ff9a, emissive: 0x16b565, emissiveIntensity: 0.8 })
    );
    board.position.copy(marker.center);
    board.position.addScaledVector(marker.normal, TRACK.width / 2 - 2.5);
    board.position.y += 2.4;
    scene.add(board);
  });
}

function addPitLaneMarkings(scene) {
  const material = new THREE.MeshStandardMaterial({
    color: 0xf6f6f0,
    roughness: 0.42,
    metalness: 0.08
  });
  [0, 1].forEach(progress => {
    const point = getPitLanePointAt(progress);
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.18, PIT_LANE.width - 0.4),
      material
    );
    line.position.copy(point.center);
    line.position.y += 0.58;
    line.rotation.y = -Math.atan2(point.flatTangent.z, point.flatTangent.x);
    line.receiveShadow = true;
    scene.add(line);
  });

  const brakingLine = new THREE.Mesh(
    createRibbonGeometry(
      pitSamples.slice(0, Math.min(42, pitSamples.length)),
      PIT_LANE.width / 2 - 0.7,
      0.6,
      18
    ),
    new THREE.MeshStandardMaterial({
      color: 0xd7d9d4,
      roughness: 0.78,
      transparent: true,
      opacity: 0.7
    })
  );
  scene.add(brakingLine);

  const stopPoint = getPitLanePointAt(PIT_LANE.boxProgress);
  const boxOutline = new THREE.Mesh(
    new THREE.BoxGeometry(9, 0.16, 5.5),
    new THREE.MeshStandardMaterial({ color: 0x49e1b5, emissive: 0x137a5e, emissiveIntensity: 0.5 })
  );
  boxOutline.position.copy(stopPoint.center);
  boxOutline.position.y += 0.62;
  boxOutline.rotation.y = -Math.atan2(stopPoint.flatTangent.z, stopPoint.flatTangent.x);
  scene.add(boxOutline);

  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-2.2, -1.2);
  arrowShape.lineTo(1.2, -1.2);
  arrowShape.lineTo(1.2, -2.5);
  arrowShape.lineTo(4, 0);
  arrowShape.lineTo(1.2, 2.5);
  arrowShape.lineTo(1.2, 1.2);
  arrowShape.lineTo(-2.2, 1.2);
  arrowShape.closePath();
  const arrowGeometry = new THREE.ShapeGeometry(arrowShape);
  arrowGeometry.rotateX(-Math.PI / 2);
  const arrows = new THREE.InstancedMesh(
    arrowGeometry,
    new THREE.MeshStandardMaterial({
      color: 0x43f4be,
      emissive: 0x13b88c,
      emissiveIntensity: 1.3,
      roughness: 0.38,
      side: THREE.DoubleSide
    }),
    6
  );
  const dummy = new THREE.Object3D();
  let arrowCount = 0;
  for (let index = 0; index < 6; index += 1) {
    const progress = index / 5;
    const point = pitEntryCurve.getPointAt(progress);
    const tangent = pitEntryCurve.getTangentAt(progress);
    dummy.position.set(point.x, point.y + 0.7, point.z);
    dummy.rotation.set(0, -Math.atan2(tangent.z, tangent.x), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    arrows.setMatrixAt(arrowCount, dummy.matrix);
    arrowCount += 1;
  }
  arrows.count = arrowCount;
  arrows.instanceMatrix.needsUpdate = true;
  scene.add(arrows);
}

function disposeTrackGroup(group) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  group.traverse(object => {
    if (!object.isMesh) return;
    if (!object.userData.sharedModelGeometry) geometries.add(object.geometry);
    if (object.userData.sharedModelMaterial) return;
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    objectMaterials.forEach(material => {
      materials.add(material);
      Object.values(material).forEach(value => {
        if (value && value.isTexture) textures.add(value);
      });
    });
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
  textures.forEach(texture => texture.dispose());
}

export function updateTrackSurface(wetness) {
  const moisture = THREE.MathUtils.clamp(wetness, 0, 1);
  trackSurfaceMaterials.forEach(material => {
    material.roughness = THREE.MathUtils.lerp(0.54, 0.18, moisture);
    material.metalness = THREE.MathUtils.lerp(0.16, 0.42, moisture);
  });
}

export function buildTrackScene(scene) {
  if (trackVisualGroup) {
    scene.remove(trackVisualGroup);
    disposeTrackGroup(trackVisualGroup);
  }
  if (trackModelGroup) scene.remove(trackModelGroup);
  animatedFlags.length = 0;
  trackSurfaceMaterials = [];
  trackVisualGroup = new THREE.Group();
  scene.add(trackVisualGroup);
  trackModelGroup = new THREE.Group();
  scene.add(trackModelGroup);
  const root = trackVisualGroup;
  const groundColors = {
    coastal: 0x39734b,
    forest: 0x31583d,
    desert: 0xa88354,
    urban: 0x4d625b
  };
  const bounds = TRACK.bounds || { centerX: 0, centerZ: 0, width: 0, depth: 0 };
  const groundWidth = Math.max(1800, bounds.width + 1100);
  const groundDepth = Math.max(1500, bounds.depth + 1100);
  const groundTexture = createTerrainTexture(TRACK.theme, groundWidth, groundDepth);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(groundWidth, groundDepth),
    new THREE.MeshStandardMaterial({
      color: groundColors[TRACK.theme],
      map: groundTexture,
      roughness: 1
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(bounds.centerX, -7, bounds.centerZ);
  ground.receiveShadow = true;
  root.add(ground);

  const facadeTextures = createFacadeTextures();
  addHills(root);
  addTrees(root);
  addPaddock(root);
  addSponsorBoards(root);
  addAnimatedFlags(root);
  addPedestrianBridges(root);
  addHorizonStructures(root);
  if (TRACK.theme === "urban") addCityBuildings(root, facadeTextures);
  const grandstandLocations = getGrandstandLocations();
  const grandstandPlacements = grandstandLocations.map(location => ({
    position: new THREE.Vector3(location.position.x, -7, location.position.z),
    tangent: location.tangent,
    reverse: location.side < 0
  }));
  const hasGrandstandModels = addTrackModelInstances(
    trackModelGroup,
    trackModels.grandstand,
    grandstandPlacements,
    146,
    "along",
    "grandstand.glb",
    { targetHeight: 24 }
  );
  addGrandstands(root, !hasGrandstandModels, grandstandLocations);
  addCurvedLightPoles(root);

  const asphaltTextures = createAsphaltTexture();
  const asphalt = new THREE.MeshStandardMaterial({
    color: 0xd7d9d8,
    map: asphaltTextures.map,
    bumpMap: asphaltTextures.bumpMap,
    bumpScale: 0.035,
    roughnessMap: asphaltTextures.roughnessMap,
    roughness: 0.5,
    metalness: 0.18,
    side: THREE.DoubleSide
  });
  const pitAsphalt = new THREE.MeshStandardMaterial({
    color: 0xd7d9d8,
    map: asphaltTextures.map,
    bumpMap: asphaltTextures.bumpMap,
    bumpScale: 0.03,
    roughnessMap: asphaltTextures.roughnessMap,
    roughness: 0.84,
    side: THREE.DoubleSide
  });
  trackSurfaceMaterials = [asphalt, pitAsphalt];
  updateTrackSurface(TRACK.wetness);
  const runoffColors = { coastal: 0x5c9e76, forest: 0x4a845a, desert: 0xb8915e, urban: 0x647d6c };
  const gravelColors = { coastal: 0xc3a675, forest: 0x9c8b69, desert: 0xc3a675, urban: 0x85857c };
  const runoff = new THREE.MeshStandardMaterial({ color: runoffColors[TRACK.theme], roughness: 0.9, side: THREE.DoubleSide });
  const gravel = new THREE.MeshStandardMaterial({ color: gravelColors[TRACK.theme], roughness: 1, side: THREE.DoubleSide });

  addRibbon(root, trackSamples, TRACK.width / 2 + 17, gravel, 0.06, 40);
  addRibbon(root, trackSamples, TRACK.width / 2 + 6, runoff, 0.12, 40);
  addRibbon(root, trackSamples, TRACK.width / 2, asphalt, 0.32, 36);
  addRibbon(root, pitSamples, PIT_LANE.width / 2 + 5, runoff, 0.12, 36);
  addRibbon(root, pitSamples, PIT_LANE.width / 2, pitAsphalt, 0.34, 32);
  addRibbon(root, pitEntrySamples, PIT_LANE.width / 2 + 4, runoff, 0.12, 28);
  addRibbon(root, pitEntrySamples, PIT_LANE.width / 2, pitAsphalt, 0.35, 26);
  addRibbon(root, pitExitSamples, PIT_LANE.width / 2 + 4, runoff, 0.12, 28);
  addRibbon(root, pitExitSamples, PIT_LANE.width / 2, pitAsphalt, 0.35, 26);

  addEdgeLines(root, trackSamples, TRACK.width / 2 - 0.7, 0xf0f0e9, 0.55, 0.55);
  addEdgeLines(root, pitSamples, PIT_LANE.width / 2 - 0.65, 0xf0f0e9, 0.57, 0.45);
  addEdgeLines(root, pitEntrySamples, PIT_LANE.width / 2 - 0.65, 0xf0f0e9, 0.57, 0.45);
  addEdgeLines(root, pitExitSamples, PIT_LANE.width / 2 - 0.65, 0xf0f0e9, 0.57, 0.45);
  addCurbs(root);
  addBrakeMarks(root);
  addBrakeDistanceBoards(root);
  addDashedLine(root, pitSamples, 0, 0xecefe9, 0.35);
  addDrsZone(root);

  addBarriers(root);
  addPitLaneWalls(root);

  addStartLine(root);
  const startPoint = getTrackPointAt(0);
  const startGantryPlacement = {
    position: startPoint.center.clone().add(new THREE.Vector3(0, 0.32, 0)),
    tangent: startPoint.flatTangent
  };
  const startGantrySpan = (TRACK.wallOffset + 6) * 2 + 10;
  const startGantryHeight = 24;
  const startGantryData = trackModels.startGantry
    ? getTrackModelParts(trackModels.startGantry)
    : null;
  const startGantryPanel = getStartGantryPanelPart(startGantryData);
  const startPanelLift = getStartGantryPanelLift(
    startGantryData,
    startGantryPanel,
    startGantryPlacement,
    startGantrySpan,
    startGantryHeight
  );
  const hasStartGantryModel = addTrackModelInstances(
    trackModelGroup,
    trackModels.startGantry,
    [startGantryPlacement],
    startGantrySpan,
    "across",
    "start_gantry.glb",
    {
      targetHeight: startGantryHeight,
      partOffset: (part, data) => getStartGantryPartOffset(
        part,
        data,
        startGantryPanel,
        startPanelLift,
        Math.max(startGantrySpan / data.size[data.size.x >= data.size.z ? "x" : "z"], startGantryHeight / data.size.y)
      )
    }
  );
  startLightInstances = hasStartGantryModel
    ? addStartGantryModelLights(
      root,
      trackModels.startGantry,
      startGantryPanel,
      startGantryPlacement,
      startGantrySpan,
      startGantryHeight,
      startPanelLift
    )
    : addStartGantry(root);
  if (!startLightInstances) startLightInstances = addStartGantry(root);
  const pitBuildingPlacements = getPitBuildingPlacements();
  const hasPitBuildingModel = addTrackModelInstances(
    trackModelGroup,
    trackModels.pitBuilding,
    pitBuildingPlacements,
    36,
    "along",
    "pit_building.glb",
    { targetHeight: 14 }
  );
  if (!hasPitBuildingModel) addPitBuildings(root, facadeTextures, pitBuildingPlacements);
  addPitLaneMarkings(root);
  addPitSpeedSign(root);
}

export function setStartLightState(litCount = 0) {
  if (!startLightInstances) return;
  const count = THREE.MathUtils.clamp(Math.floor(litCount), 0, 5);
  for (let index = 0; index < startLightInstances.count; index += 1) {
    const column = Math.floor(index / 4);
    startLightInstances.setColorAt(index, new THREE.Color(column < count ? 0xff3446 : 0x4b1118));
  }
  startLightInstances.instanceColor.needsUpdate = true;
}

export function getPitLaneClearance() {
  let minimum = Infinity;
  for (let index = 0; index < pitSamples.length; index += 4) {
    const sample = pitSamples[index];
    const distance = getTrackPosition(sample.x, sample.z).distance;
    minimum = Math.min(minimum, distance);
  }
  return minimum;
}
