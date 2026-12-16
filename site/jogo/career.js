import { satisfiesCompoundRule } from "./strategy.js";

const STORAGE_KEY = "pista-aberta-career-v1";
const SCHEMA_VERSION = 1;
const DRIVER_POINTS = Object.freeze([25, 18, 15, 12, 10, 8, 6, 4, 2, 1]);
const SPRINT_POINTS = Object.freeze([8, 7, 6, 5, 4, 3, 2, 1]);
const DEPARTMENT_IDS = Object.freeze(["powerUnit", "aerodynamics", "chassis", "reliability"]);

const TEAM_DEFINITIONS = [
  ["alpine", "Enstone Aurora", ["A. Silva", "T. Morais"]],
  ["aston-martin", "Emerald Works", ["D. Rocha", "M. Vale"]],
  ["audi", "Ingolstadt Scarlet", ["R. Neves", "C. Pinto"]],
  ["cadillac", "Detroit Forge", ["J. Reis", "L. Matos"]],
  ["ferrari", "Maranello Rosso", ["PILOTO", "G. Faria"]],
  ["haas", "Carolina Motorsport", ["B. Lopes", "F. Costa"]],
  ["mclaren", "Woking Papaya", ["I. Santos", "P. Nunes"]],
  ["mercedes", "Brackley Silver", ["V. Almeida", "N. Correia"]],
  ["racing-bulls", "Faenza Blue", ["S. Gomes", "A. Freitas"]],
  ["red-bull", "Milton Keynes Bull", ["M. Ferreira", "D. Azevedo"]],
  ["williams", "Grove Racing", ["R. Martins", "T. Oliveira"]]
];

const fallbackColors = [
  "#2293D1", "#229971", "#F50537", "#9CA3AF", "#E8002D", "#D6D8DA",
  "#FF8000", "#27F4D2", "#6692FF", "#3671C6", "#64C4FF"
];

export const CAREER_TEAMS = Object.freeze(TEAM_DEFINITIONS.map(([id, name, drivers], index) => {
  const source = Array.isArray(window.EQUIPAS)
    ? window.EQUIPAS.find(team => team.slug === id)
    : null;
  return Object.freeze({
    id,
    slug: id,
    name,
    drivers: Object.freeze(drivers),
    color: source && /^#[\da-f]{6}$/i.test(source.cor) ? source.cor : fallbackColors[index]
  });
}));

export const DEPARTMENTS = Object.freeze([
  Object.freeze({ id: "powerUnit", name: "Unidade Motriz", impact: "Velocidade máxima e eficiência ERS." }),
  Object.freeze({ id: "aerodynamics", name: "Aerodinâmica", impact: "Aderência em curva rápida e eficácia do DRS." }),
  Object.freeze({ id: "chassis", name: "Chassis", impact: "Agilidade e menor desgaste dos pneus." }),
  Object.freeze({ id: "reliability", name: "Fiabilidade", impact: "Reduz a probabilidade de falha mecânica." })
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const teamById = new Map(CAREER_TEAMS.map(team => [team.id, team]));

function getTeamIndex(teamId) {
  return CAREER_TEAMS.findIndex(team => team.id === teamId);
}

function createStandings(teamId, driverName) {
  const drivers = CAREER_TEAMS.flatMap(team => team.drivers.map((name, slot) => {
    const isPlayer = team.id === teamId && slot === 0;
    return {
      id: isPlayer ? "player" : `${team.id}-${slot + 1}`,
      name: isPlayer ? driverName : name,
      teamId: team.id,
      points: 0,
      wins: 0
    };
  }));
  const teams = CAREER_TEAMS.map(team => ({ id: team.id, name: team.name, points: 0, wins: 0 }));
  return { drivers, teams };
}

function makeObjective(teamId, round) {
  const teamIndex = getTeamIndex(teamId);
  if (round % 2 === 1) {
    return { type: "beat-teammate", target: null, text: "Termina à frente do teu colega de equipa." };
  }
  const target = Math.min(18, 9 + teamIndex);
  return { type: "finish-position", target, text: `Termina entre os primeiros ${target}.` };
}

function makeInitialUpgrades(teamId) {
  const level = Math.max(2, 8 - Math.floor(getTeamIndex(teamId) * 0.5));
  return Object.fromEntries(DEPARTMENT_IDS.map(id => [id, level]));
}

function makeContractOffers(state) {
  if (state.prestige < 35 || state.reputation < 45) return [];
  const currentIndex = getTeamIndex(state.teamId);
  const eligible = CAREER_TEAMS
    .slice(0, currentIndex)
    .map(team => team.id);
  const offerCount = state.prestige >= 70 ? eligible.length : Math.min(2, eligible.length);
  return eligible.slice(0, offerCount);
}

function makeSeasonTables(state) {
  const standings = createStandings(state.teamId, state.driver.name);
  state.driverStandings = standings.drivers;
  state.constructorStandings = standings.teams;
}

export function createCareerState({ driverName, acronym, teamId }) {
  const name = String(driverName || "").trim();
  const code = String(acronym || "").trim().toUpperCase();
  if (name.length < 2 || name.length > 24) throw new Error("O nome do piloto deve ter entre 2 e 24 caracteres.");
  if (!/^[A-Z0-9]{2,3}$/.test(code)) throw new Error("A sigla deve ter 2 ou 3 letras ou números.");
  if (!teamById.has(teamId)) throw new Error("Seleciona uma equipa válida.");

  const state = {
    schemaVersion: SCHEMA_VERSION,
    season: 1,
    round: 0,
    stage: "qualifying",
    seasonComplete: false,
    driver: { id: "player", name, acronym: code },
    teamId,
    reputation: 50,
    prestige: 10,
    researchPoints: 0,
    upgrades: makeInitialUpgrades(teamId),
    objective: makeObjective(teamId, 0),
    qualifyingResults: null,
    gridOrder: null,
    sprintOrder: null,
    lastWeekend: null,
    lastSessionResult: null,
    calendarResults: [],
    seasonArchive: [],
    contractOffers: []
  };
  makeSeasonTables(state);
  return state;
}

function validateCareerState(state) {
  if (!state || typeof state !== "object" || state.schemaVersion !== SCHEMA_VERSION
      || !teamById.has(state.teamId) || !state.driver || typeof state.driver.name !== "string") {
    throw new Error("O ficheiro não contém uma carreira compatível.");
  }
  const expectedDriverIds = new Set(getCareerDrivers(state).map(driver => driver.id));
  const savedDriverIds = Array.isArray(state.driverStandings)
    ? state.driverStandings.map(driver => driver && driver.id)
    : [];
  const validOrder = order => order === null
    || (Array.isArray(order)
      && order.length === 22
      && new Set(order).size === 22
      && order.every(id => expectedDriverIds.has(id)));
  if (!Number.isInteger(state.season) || state.season < 1
      || !Number.isInteger(state.round) || state.round < 0 || state.round > 22
      || !["qualifying", "sprint", "race", "seasonComplete"].includes(state.stage)
      || state.seasonComplete !== (state.stage === "seasonComplete")
      || !teamById.has(state.teamId)
      || !state.driver || typeof state.driver.name !== "string"
      || state.driver.name.length < 2 || state.driver.name.length > 24
      || !/^[A-Z0-9]{2,3}$/.test(state.driver.acronym)
      || !Number.isFinite(state.reputation) || state.reputation < 0 || state.reputation > 100
      || !Number.isFinite(state.prestige) || state.prestige < 0 || state.prestige > 100
      || !Number.isInteger(state.researchPoints) || state.researchPoints < 0
      || !state.upgrades || !DEPARTMENT_IDS.every(id => Number.isInteger(state.upgrades[id])
        && state.upgrades[id] >= 1 && state.upgrades[id] <= 10)
      || !Array.isArray(state.driverStandings) || state.driverStandings.length !== 22
      || !Array.isArray(state.constructorStandings) || state.constructorStandings.length !== 11
      || !Array.isArray(state.calendarResults) || !Array.isArray(state.seasonArchive)
      || !Array.isArray(state.contractOffers)
      || !state.objective || !["finish-position", "beat-teammate"].includes(state.objective.type)
      || typeof state.objective.text !== "string"
      || (state.objective.type === "finish-position" && !Number.isInteger(state.objective.target))
      || savedDriverIds.length !== 22 || new Set(savedDriverIds).size !== 22
      || savedDriverIds.some(id => !expectedDriverIds.has(id))
      || state.driverStandings.some(driver => !driver || typeof driver.name !== "string"
        || !teamById.has(driver.teamId) || !Number.isFinite(driver.points) || driver.points < 0
        || !Number.isInteger(driver.wins) || driver.wins < 0)
      || state.constructorStandings.some(team => !team || !teamById.has(team.id)
        || !Number.isFinite(team.points) || team.points < 0 || !Number.isInteger(team.wins) || team.wins < 0)
      || !validOrder(state.gridOrder) || !validOrder(state.sprintOrder)
      || (state.qualifyingResults !== null
        && (!Array.isArray(state.qualifyingResults) || state.qualifyingResults.length !== 22
          || state.qualifyingResults.some(result => !result || !expectedDriverIds.has(result.driverId)
            || !Number.isFinite(result.time) || !Number.isInteger(result.position))))
      || state.contractOffers.some(teamId => !teamById.has(teamId))
      || state.calendarResults.some(result => !result || !Number.isInteger(result.round)
        || result.round < 1 || result.round > 23 || !Number.isInteger(result.playerPosition)
        || result.playerPosition < 1 || result.playerPosition > 22
        || !Number.isFinite(result.playerPoints) || result.playerPoints < 0)) {
    throw new Error("A carreira guardada está incompleta ou foi alterada.");
  }
  return state;
}

export function loadCareer() {
  let serialized;
  try {
    serialized = window.localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    throw new Error(`Não foi possível ler a carreira guardada: ${error.message}`);
  }
  if (serialized === null) return null;
  let state;
  try {
    state = JSON.parse(serialized);
  } catch (error) {
    throw new Error(`A carreira guardada não é JSON válido: ${error.message}`);
  }
  return validateCareerState(state);
}

export function saveCareer(state) {
  validateCareerState(state);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    throw new Error(`Não foi possível guardar a carreira: ${error.message}`);
  }
}

export function exportCareer(state) {
  validateCareerState(state);
  return JSON.stringify({
    application: "pista-aberta-career",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    career: state
  }, null, 2);
}

export function importCareer(serialized) {
  let data;
  try {
    data = JSON.parse(serialized);
  } catch (error) {
    throw new Error(`O ficheiro selecionado não é JSON válido: ${error.message}`);
  }
  if (!data || typeof data !== "object"
      || data.application !== "pista-aberta-career"
      || data.schemaVersion !== SCHEMA_VERSION) {
    throw new Error("Este ficheiro não é um backup de carreira compatível.");
  }
  const state = validateCareerState(data.career);
  return JSON.parse(JSON.stringify(state));
}

export function getCareerDrivers(state) {
  return CAREER_TEAMS.flatMap(team => team.drivers.map((name, slot) => {
    const isPlayer = team.id === state.teamId && slot === 0;
    return {
      id: isPlayer ? "player" : `${team.id}-${slot + 1}`,
      name: isPlayer ? state.driver.name : name,
      team: team.name,
      teamId: team.id,
      color: team.color,
      player: isPlayer,
      lane: slot === 0 ? -6 : 6,
      skill: 0.92 + ((getTeamIndex(team.id) * 3 + slot * 2) % 8) * 0.01,
      slot
    };
  }));
}

export function getTeamPerformance(state, teamId) {
  if (teamId === state.teamId) return { ...state.upgrades };
  const level = Math.max(2, 8 - Math.floor(getTeamIndex(teamId) * 0.5));
  return Object.fromEntries(DEPARTMENT_IDS.map(id => [id, level]));
}

function sortResults(results) {
  return [...results].sort((first, second) => first.time - second.time);
}

export function generateQualifyingResults(state, baseLapSeconds, random = Math.random) {
  const driverData = getCareerDrivers(state);
  const playerPerformance = getTeamPerformance(state, state.teamId);
  return sortResults(driverData.map(driver => {
    const teamIndex = getTeamIndex(driver.teamId);
    const performance = driver.player
      ? playerPerformance
      : getTeamPerformance(state, driver.teamId);
    const performanceBonus = (performance.powerUnit + performance.aerodynamics - 2) * 0.035;
    const playerBonus = driver.player ? state.reputation * 0.002 : 0;
    const time = baseLapSeconds
      + teamIndex * 0.22
      + driver.slot * 0.09
      + random() * 1.15
      - performanceBonus
      - playerBonus;
    return { driverId: driver.id, time: Math.max(1, time) };
  }));
}

function setQualifyingResults(state, results) {
  const validIds = new Set(getCareerDrivers(state).map(driver => driver.id));
  if (!Array.isArray(results) || results.length !== 22
      || results.some(result => !validIds.has(result.driverId) || !Number.isFinite(result.time))
      || new Set(results.map(result => result.driverId)).size !== 22) {
    throw new Error("A classificação da qualificação tem de conter os 22 pilotos.");
  }
  const ordered = sortResults(results).map((result, index) => ({
    driverId: result.driverId,
    time: result.time,
    position: index + 1
  }));
  state.qualifyingResults = ordered;
  state.gridOrder = ordered.map(result => result.driverId);
  state.sprintOrder = null;
  state.stage = stateCircuitIsSprint(state) ? "sprint" : "race";
  const playerResult = ordered.find(result => result.driverId === "player");
  state.lastSessionResult = {
    type: "qualifying",
    position: playerResult.position,
    time: playerResult.time
  };
  return ordered;
}

function stateCircuitIsSprint(state) {
  return Boolean(state.isSprintRound);
}

export function getSessionPoints(sessionType, position, fastestLap = false) {
  const scale = sessionType === "sprint" ? SPRINT_POINTS : DRIVER_POINTS;
  const points = scale[position - 1] || 0;
  return points + (sessionType === "race" && fastestLap ? 1 : 0);
}

export function completeQualifying(state, results, isSprintWeekend) {
  state.isSprintRound = Boolean(isSprintWeekend);
  return setQualifyingResults(state, results);
}

export function simulateQualifying(state, baseLapSeconds, isSprintWeekend = Boolean(state.isSprintRound), random = Math.random) {
  const results = generateQualifyingResults(state, baseLapSeconds, random);
  return completeQualifying(state, results, isSprintWeekend);
}

function scoreTable(state, sessionType, order, fastestLapId, raceEligible) {
  order.forEach((driverId, index) => {
    let points = getSessionPoints(sessionType, index + 1, driverId === fastestLapId);
    if (sessionType === "race" && driverId === "player" && !raceEligible) points = 0;
    const driver = state.driverStandings.find(entry => entry.id === driverId);
    if (!driver) return;
    driver.points += points;
    const isEligible = driverId !== "player" || raceEligible;
    if (index === 0 && sessionType === "race" && isEligible) driver.wins += 1;
    const constructor = state.constructorStandings.find(entry => entry.id === driver.teamId);
    if (constructor) {
      constructor.points += points;
      if (index === 0 && sessionType === "race" && isEligible) constructor.wins += 1;
    }
  });
}

function getObjectiveOutcome(state, position, order) {
  const playerIndex = order.indexOf("player");
  if (state.objective.type === "beat-teammate") {
    const teammate = getCareerDrivers(state).find(driver => (
      driver.teamId === state.teamId && !driver.player
    ));
    return !teammate || playerIndex < order.indexOf(teammate.id);
  }
  return position <= state.objective.target;
}

function updateCareerTables(state) {
  state.driverStandings.sort((first, second) => (
    second.points - first.points || second.wins - first.wins || first.name.localeCompare(second.name)
  ));
  state.constructorStandings.sort((first, second) => (
    second.points - first.points || second.wins - first.wins || first.name.localeCompare(second.name)
  ));
}

function completeSeason(state) {
  state.seasonComplete = true;
  state.stage = "seasonComplete";
  state.contractOffers = makeContractOffers(state);
  state.seasonArchive.push({
    season: state.season,
    champion: state.driverStandings[0] ? state.driverStandings[0].id : null,
    playerPosition: state.driverStandings.findIndex(driver => driver.id === "player") + 1,
    driverPoints: state.driverStandings.find(driver => driver.id === "player")?.points || 0,
    teamPosition: state.constructorStandings.findIndex(team => team.id === state.teamId) + 1,
    teamPoints: state.constructorStandings.find(team => team.id === state.teamId)?.points || 0
  });
}

export function completeRaceWeekend(state, {
  sessionType,
  order,
  fastestLapId = null,
  dryCompoundsUsed = 1,
  raceWasWet = false,
  mechanicalFault = false,
  crashIncident = false,
  circuit
}) {
  if (sessionType === "sprint" && state.stage !== "sprint") {
    throw new Error("A corrida Sprint não está disponível nesta etapa.");
  }
  if (sessionType === "race" && state.stage !== "race") {
    throw new Error("A corrida principal ainda não está disponível.");
  }
  const validIds = new Set(getCareerDrivers(state).map(driver => driver.id));
  if (!Array.isArray(order) || order.length !== 22 || new Set(order).size !== 22
      || order.some(id => !validIds.has(id))) {
    throw new Error("O resultado da corrida não contém os 22 pilotos.");
  }

  const playerPosition = order.indexOf("player") + 1;
  const raceEligible = sessionType !== "race"
    || satisfiesCompoundRule(raceWasWet, dryCompoundsUsed);
  scoreTable(state, sessionType, order, fastestLapId, raceEligible);
  updateCareerTables(state);

  if (sessionType === "sprint") {
    state.sprintOrder = [...order];
    state.gridOrder = [...order];
    state.stage = "race";
    state.lastSessionResult = {
      type: "sprint",
      position: playerPosition,
      points: SPRINT_POINTS[playerPosition - 1] || 0
    };
    return {
      playerPosition,
      playerPoints: SPRINT_POINTS[playerPosition - 1] || 0,
      raceEligible: true
    };
  }

  const objectiveMet = raceEligible && getObjectiveOutcome(state, playerPosition, order);
  const reputationDelta = (objectiveMet && !crashIncident ? 8 : -6)
    + (mechanicalFault ? -5 : 0);
  state.reputation = clamp(state.reputation + reputationDelta, 0, 100);
  const prestigeDelta = objectiveMet && !crashIncident ? 5 + (playerPosition <= 3 ? 2 : 0) : -2;
  state.prestige = clamp(state.prestige + prestigeDelta, 0, 100);
  const researchEarned = playerPosition <= 5 ? 4 : playerPosition <= 10 ? 3 : playerPosition <= 15 ? 2 : 1;
  state.researchPoints += researchEarned;

  const playerPoints = DRIVER_POINTS[playerPosition - 1] || 0;
  const fastestLapPoint = raceEligible && fastestLapId === "player" ? 1 : 0;
  const summary = {
    season: state.season,
    round: state.round + 1,
    circuitId: circuit.id,
    circuitName: circuit.name,
    playerPosition,
    playerPoints: (raceEligible ? playerPoints : 0) + fastestLapPoint,
    fastestLap: fastestLapId === "player",
    raceEligible,
    objectiveMet,
    reputationDelta,
    researchEarned,
    mechanicalFault,
    crashIncident
  };
  state.lastWeekend = summary;
  state.lastSessionResult = { type: "race", ...summary };
  state.calendarResults.push(summary);
  state.isSprintRound = false;

  if (state.round >= 22) {
    completeSeason(state);
  } else {
    state.round += 1;
    state.stage = "qualifying";
    state.qualifyingResults = null;
    state.gridOrder = null;
    state.sprintOrder = null;
    state.objective = makeObjective(state.teamId, state.round);
  }
  return { ...summary };
}

export function requestUpgrade(state, departmentId) {
  if (!DEPARTMENT_IDS.includes(departmentId)) throw new Error("Departamento de I&D inválido.");
  if (state.reputation < 60) throw new Error("A reputação tem de chegar a 60 para pedir melhorias prioritárias.");
  const level = state.upgrades[departmentId];
  if (level >= 10) throw new Error("Este departamento já atingiu o nível máximo.");
  const cost = level + 2;
  if (state.researchPoints < cost) throw new Error(`São necessários ${cost} pontos de pesquisa.`);
  state.researchPoints -= cost;
  state.upgrades[departmentId] = level + 1;
  return { level: level + 1, cost };
}

export function startNewSeason(state, teamId = state.teamId) {
  if (!state.seasonComplete) throw new Error("A temporada ainda não terminou.");
  if (state.contractOffers.length && teamId !== state.teamId && !state.contractOffers.includes(teamId)) {
    throw new Error("Escolhe uma equipa que tenha apresentado contrato.");
  }
  if (!teamById.has(teamId)) throw new Error("Equipa inválida.");
  state.season += 1;
  state.round = 0;
  state.teamId = teamId;
  state.driver.teamId = teamId;
  state.stage = "qualifying";
  state.seasonComplete = false;
  state.calendarResults = [];
  state.qualifyingResults = null;
  state.gridOrder = null;
  state.sprintOrder = null;
  state.lastWeekend = null;
  state.lastSessionResult = null;
  state.isSprintRound = false;
  state.contractOffers = [];
  state.objective = makeObjective(teamId, 0);
  makeSeasonTables(state);
}

export function getSortedStandings(state, type) {
  const standings = type === "constructors" ? state.constructorStandings : state.driverStandings;
  return [...standings].sort((first, second) => (
    second.points - first.points || second.wins - first.wins || first.name.localeCompare(second.name)
  ));
}