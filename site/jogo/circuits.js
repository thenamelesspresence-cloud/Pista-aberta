const CIRCUIT_LAYOUTS = [
  ["bahrain", "Bahrain International Circuit", "Sakhir, Bahrain", "desert", 24, 0.42, 0.68, 0.12, 0.64, 0.08, 0.14, 0.31, 0, "bh-2002"],
  ["jeddah", "Jeddah Corniche Circuit", "Jeddah, Arábia Saudita", "coastal", 22, 0.08, 0.04, 0.17, 0.22, 0.13, 0.08, 0.23, 0, "sa-2021"],
  ["albert_park", "Albert Park Grand Prix Circuit", "Melbourne, Austrália", "urban", 23, 0.18, 0.42, 0.11, 0.79, 0.05, 0.12, 0.29, 0, "au-1953"],
  ["shanghai", "Shanghai International Circuit", "Xangai, China", "urban", 20, 0.52, 0.27, 0.08, 0.37, 0.11, 0.04, 0.48, 1, "cn-2004"],
  ["suzuka", "Suzuka International Racing Course", "Suzuka, Japão", "forest", 25, 0.38, 0.61, 0.15, 0.53, 0.07, 0.17, 0.32, 0, "jp-1962"],
  ["miami", "Miami International Autodrome", "Miami, Estados Unidos", "urban", 21, 0.12, 0.12, 0.19, 0.16, 0.16, 0.05, 0.21, 1, "us-2022"],
  ["monaco", "Circuit de Monaco", "Monte Carlo, Mónaco", "urban", 24, 0.32, 0.49, 0.09, 0.91, 0.04, 0.13, 0.30, 0, "mc-1929"],
  ["villeneuve", "Circuit Gilles-Villeneuve", "Montreal, Canadá", "urban", 22, 0.58, 0.33, 0.13, 0.46, 0.09, 0.06, 0.43, 0, "ca-1978"],
  ["catalunya", "Circuit de Barcelona-Catalunya", "Barcelona, Espanha", "coastal", 25, 0.46, 0.76, 0.1, 0.68, 0.12, 0.2, 0.34, 0, "es-1991"],
  ["red_bull_ring", "Red Bull Ring", "Spielberg, Áustria", "forest", 23, 0.03, 0.16, 0.21, 0.31, 0.17, 0.07, 0.2, 1, "at-1969"],
  ["silverstone", "Silverstone Circuit", "Silverstone, Reino Unido", "forest", 24, 0.25, 0.57, 0.14, 0.84, 0.06, 0.18, 0.35, 0, "gb-1948"],
  ["hungaroring", "Hungaroring", "Budapeste, Hungria", "forest", 21, 0.63, 0.22, 0.1, 0.42, 0.08, 0.1, 0.4, 0, "hu-1986"],
  ["spa", "Circuit de Spa-Francorchamps", "Stavelot, Bélgica", "forest", 26, 0.35, 0.7, 0.18, 0.73, 0.14, 0.19, 0.3, 1, "be-1925"],
  ["zandvoort", "Circuit Zandvoort", "Zandvoort, Países Baixos", "coastal", 22, 0.1, 0.08, 0.07, 0.27, 0.13, 0.09, 0.25, 0, "nl-1948"],
  ["monza", "Autodromo Nazionale Monza", "Monza, Itália", "forest", 23, 0.28, 0.37, 0.2, 0.96, 0.06, 0.22, 0.36, 0, "it-1922"],
  ["baku", "Baku City Circuit", "Baku, Azerbaijão", "urban", 21, 0.68, 0.3, 0.16, 0.49, 0.1, 0.05, 0.45, 0, "az-2016"],
  ["marina_bay", "Marina Bay Street Circuit", "Singapura", "urban", 25, 0.4, 0.82, 0.12, 0.59, 0.11, 0.16, 0.34, 0, "sg-2008"],
  ["americas", "Circuit of The Americas", "Austin, Estados Unidos", "desert", 22, 0.02, 0.18, 0.18, 0.34, 0.18, 0.03, 0.18, 1, "us-2012"],
  ["rodriguez", "Autódromo Hermanos Rodríguez", "Cidade do México", "urban", 24, 0.22, 0.52, 0.08, 0.88, 0.04, 0.15, 0.33, 0, "mx-1962"],
  ["interlagos", "Autódromo José Carlos Pace", "São Paulo, Brasil", "forest", 20, 0.56, 0.25, 0.14, 0.39, 0.12, 0.07, 0.44, 0, "br-1940"],
  ["vegas", "Las Vegas Strip Circuit", "Las Vegas, Estados Unidos", "urban", 26, 0.36, 0.73, 0.2, 0.7, 0.16, 0.24, 0.39, 0, "us-2023"],
  ["losail", "Lusail International Circuit", "Lusail, Qatar", "desert", 23, 0.16, 0.46, 0.17, 0.99, 0.05, 0.18, 0.3, 1, "qa-2004"],
  ["yas_marina", "Yas Marina Circuit", "Abu Dhabi, Emirados Árabes", "urban", 25, 0.44, 0.65, 0.09, 0.62, 0.12, 0.14, 0.37, 0, "ae-2009"]
];

function createAnchors(layout, index) {
  const [, , , , width, phase, amplitude, twist, rotation, elevation, shortWave, longWave] = layout;
  const radiusX = 315 + (index % 4) * 17;
  const radiusZ = 250 + (index % 5) * 15;
  const anchors = [];

  for (let point = 0; point < 24; point += 1) {
    const angle = -Math.PI / 2 + point / 24 * Math.PI * 2;
    const radial = 1
      + Math.sin(angle * 3 + phase * Math.PI * 2) * amplitude * 0.18
      + Math.cos(angle * 5 - phase * Math.PI) * shortWave * 0.16
      + Math.sin(angle * 2 + twist * Math.PI * 2) * longWave * 0.12;
    const x = radiusX * radial * Math.cos(angle);
    const z = radiusZ * radial * Math.sin(angle);
    const rotatedX = x * Math.cos(rotation) - z * Math.sin(rotation);
    const rotatedZ = x * Math.sin(rotation) + z * Math.cos(rotation);
    const y = Math.max(0, Math.sin(angle * 2 + phase * Math.PI) * elevation * 48);
    anchors.push([rotatedX, y, rotatedZ]);
  }

  return anchors;
}

export const CIRCUITS = Object.freeze(CIRCUIT_LAYOUTS.map((layout, index) => {
  const [
    id, name, location, theme, width, phase, amplitude, twist, rotation,
    elevation, shortWave, longWave, sprint, mapId
  ] = layout;
  const drsStart = (0.025 + phase * 0.055) % 0.72;
  const drsEnd = drsStart + 0.11 + amplitude * 0.035;

  return Object.freeze({
    id,
    name,
    location,
    theme,
    width,
    wallOffset: width / 2 + 16,
    pitLaneOffset: width / 2 + 40,
    mapId,
    anchors: Object.freeze(createAnchors(layout, index).map(anchor => Object.freeze(anchor))),
    drsZones: Object.freeze([
      Object.freeze([drsStart, drsEnd]),
      Object.freeze([0.58 + twist * 0.08, 0.68 + twist * 0.08])
    ]),
    rainProbability: Math.min(0.82, 0.08 + phase * 0.24 + longWave * 0.7),
    sprint: Boolean(sprint)
  });
}));

const circuitsById = new Map(CIRCUITS.map(circuit => [circuit.id, circuit]));
const circuitMapCache = new Map();
const circuitMapRequests = new Map();
const CIRCUIT_MAPS_URL = "https://raw.githubusercontent.com/bacinger/f1-circuits/master/circuits/";

export function getCircuitById(id) {
  return circuitsById.get(id) || CIRCUITS[0];
}

export async function loadCircuitAnchors(circuit) {
  if (!circuit || !circuit.mapId) return null;
  if (circuitMapCache.has(circuit.mapId)) return circuitMapCache.get(circuit.mapId);

  let request = circuitMapRequests.get(circuit.mapId);
  if (!request) {
    request = (async () => {
      const response = await fetch(`${CIRCUIT_MAPS_URL}${circuit.mapId}.geojson`);
      if (!response.ok) throw new Error(`O mapa do circuito respondeu com HTTP ${response.status}.`);
      const geojson = await response.json();
      const coordinates = geojson.features && geojson.features[0]
        && geojson.features[0].geometry && geojson.features[0].geometry.coordinates;
      if (!Array.isArray(coordinates) || coordinates.length < 8) {
        throw new Error(`O mapa do circuito ${circuit.name} não contém um traçado válido.`);
      }

      const points = coordinates.filter(point => (
        Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1])
      ));
      if (points.length < 8) throw new Error(`O mapa do circuito ${circuit.name} tem coordenadas inválidas.`);
      const latitude = points.reduce((total, point) => total + point[1], 0) / points.length;
      const firstPoint = points[0];
      const lastPoint = points[points.length - 1];
      if (firstPoint === lastPoint || (
        Math.abs(firstPoint[0] - lastPoint[0]) < 0.00002
        && Math.abs(firstPoint[1] - lastPoint[1]) < 0.00002
      )) points.pop();
      const longitudes = points.map(point => point[0]);
      const latitudes = points.map(point => point[1]);
      const centerLongitude = (Math.min(...longitudes) + Math.max(...longitudes)) / 2;
      const centerLatitude = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
      const longitudeScale = 111320 * Math.cos(latitude * Math.PI / 180);
      const mapPoints = points.map(([longitude, pointLatitude]) => [
        (longitude - centerLongitude) * longitudeScale,
        0,
        (centerLatitude - pointLatitude) * 111320
      ]);
      const step = Math.max(1, Math.ceil(mapPoints.length / 180));
      const anchors = mapPoints.filter((_, index) => index % step === 0);
      if (anchors.length < 8) throw new Error(`Não foi possível normalizar o traçado de ${circuit.name}.`);
      circuitMapCache.set(circuit.mapId, anchors);
      return anchors;
    })();
    circuitMapRequests.set(circuit.mapId, request);
  }

  try {
    return await request;
  } finally {
    if (circuitMapRequests.get(circuit.mapId) === request) circuitMapRequests.delete(circuit.mapId);
  }
}
