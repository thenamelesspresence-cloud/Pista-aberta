export const TYRE_COMPOUNDS = Object.freeze([
  Object.freeze({ id: "soft", name: "MACIO C5", short: "C5", color: "#e54a4a", grip: 1.15, wearRate: 1.15 }),
  Object.freeze({ id: "medium", name: "MÉDIO C3", short: "C3", color: "#f0c84b", grip: 1, wearRate: 0.72 }),
  Object.freeze({ id: "hard", name: "DURO C1", short: "C1", color: "#e8edf0", grip: 0.9, wearRate: 0.48 }),
  Object.freeze({ id: "intermediate", name: "INTERMÉDIO", short: "INT", color: "#43bb73", grip: 1.02, wearRate: 0.82 }),
  Object.freeze({ id: "wet", name: "CHUVA EXTREMA", short: "WET", color: "#4b8ce8", grip: 0.98, wearRate: 0.9 })
]);
export const PIT_SPEED_LIMIT_KMH = 80;

const compoundsById = new Map(TYRE_COMPOUNDS.map(compound => [compound.id, compound]));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function getTyreCompound(id) {
  return compoundsById.get(id) || compoundsById.get("medium");
}

export function satisfiesCompoundRule(raceWasWet, distinctCompoundsUsed) {
  return Boolean(raceWasWet)
    || (Number.isInteger(distinctCompoundsUsed) && distinctCompoundsUsed >= 2);
}

export function getTyreGrip(id, wear, humidity) {
  const compound = getTyreCompound(id);
  const wetness = clamp(humidity, 0, 100);
  const wearPenalty = wear <= 70 ? 1 : 1 - ((wear - 70) / 30) * 0.38;
  let weatherPenalty = 1;

  if (id === "intermediate") {
    weatherPenalty = wetness < 15 ? 0.72 : wetness > 82 ? 0.9 : 1;
  } else if (id === "wet") {
    weatherPenalty = wetness < 32 ? 0.58 : wetness < 50 ? 0.78 : 1;
  } else if (wetness > 20) {
    weatherPenalty = 1 - clamp((wetness - 20) / 80, 0, 1) * 0.58;
  }

  return compound.grip * wearPenalty * weatherPenalty;
}

export function updateTyreWear(id, wear, deltaTime, speed, steering, braking, humidity) {
  const compound = getTyreCompound(id);
  const wetness = clamp(humidity, 0, 100);
  const dryMismatch = (id === "intermediate" || id === "wet") && wetness < 25 ? 1.75 : 1;
  const wetMismatch = id !== "intermediate" && id !== "wet" && wetness > 68
    ? 1 + (wetness - 68) / 22
    : 1;
  const load = 0.72 + clamp(speed / 95, 0, 1) * 0.32 + Math.abs(steering) * 0.45 + (braking ? 0.18 : 0);
  return clamp(wear + compound.wearRate * load * dryMismatch * wetMismatch * deltaTime, 0, 100);
}

export function createWeatherState(circuit, random = Math.random) {
  const forecast = random() < circuit.rainProbability;
  return {
    humidity: 5 + random() * 12,
    forecast,
    rainStarted: false,
    time: 0,
    variation: random() * Math.PI * 2
  };
}

export function updateWeather(state, deltaTime, completedLaps) {
  state.time += deltaTime;
  if (state.forecast && !state.rainStarted && completedLaps >= 2) {
    state.rainStarted = true;
  }

  if (state.rainStarted) {
    state.humidity = Math.min(92, state.humidity + deltaTime * 3.2);
  } else if (!state.forecast) {
    state.humidity = clamp(
      state.humidity + Math.sin(state.time * 0.08 + state.variation) * deltaTime * 0.25,
      0,
      30
    );
  }

  return state.humidity;
}

export function calculatePitStopTime(reflexError) {
  return 2 + clamp(reflexError, 0, 1) * 2.5;
}