import {
  getBarrierCollisionSegments,
  getPitLanePosition,
  getPitRoutePosition,
  getPitRouteTarget,
  getTrackPointAt,
  getTrackPosition,
  isPitEntryWindow,
  isInDrsZone,
  PIT_LANE,
  TRACK,
  wrapProgress
} from "./track.js";
import { getTyreGrip, updateTyreWear } from "./strategy.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const angleDifference = (target, current) => Math.atan2(Math.sin(target - current), Math.cos(target - current));
const getLevel = (car, department) => clamp(car.performance[department] || 1, 1, 10);
const AI_DIFFICULTY_TUNING = Object.freeze({
  beginner: Object.freeze({ pace: 0.87, steering: 1.55 }),
  competitive: Object.freeze({ pace: 1, steering: 1.7 }),
  legend: Object.freeze({ pace: 1.07, steering: 1.86 })
});
const DEFAULT_AI_TUNING = AI_DIFFICULTY_TUNING.competitive;
const COLLISION_GRACE_SECONDS = 2.5;
const CAR_HALF_LENGTH = 6.5;
const CAR_HALF_WIDTH = 2.6;
const BARRIER_COLLISION_CELL_SIZE = 40;
let indexedBarrierSegments = null;
let barrierCollisionGrid = new Map();

function getCollisionOverlap(axisX, axisZ, dx, dz, firstCos, firstSin, secondCos, secondSin) {
  const firstRadius = CAR_HALF_LENGTH * Math.abs(firstCos * axisX + firstSin * axisZ)
    + CAR_HALF_WIDTH * Math.abs(-firstSin * axisX + firstCos * axisZ);
  const secondRadius = CAR_HALF_LENGTH * Math.abs(secondCos * axisX + secondSin * axisZ)
    + CAR_HALF_WIDTH * Math.abs(-secondSin * axisX + secondCos * axisZ);
  return firstRadius + secondRadius - Math.abs(dx * axisX + dz * axisZ);
}

export function createCar({
  id,
  name,
  team,
  teamId,
  color,
  progress,
  lane = 0,
  player = false,
  tyre = "medium",
  skill = 1,
  totalLaps = 3,
  performance = {}
}) {
  const point = getTrackPointAt(progress);
  const position = point.center.clone().addScaledVector(point.normal, lane);
  const startProgress = wrapProgress(progress);
  const startsBehindLine = startProgress > 0.78;

  return {
    id,
    name,
    team,
    teamId,
    color,
    player,
    tyre,
    totalLaps,
    performance,
    tyreWear: 0,
    skill,
    x: position.x,
    z: position.z,
    angle: Math.atan2(point.flatTangent.z, point.flatTangent.x),
    speed: 0,
    rpm: 1200,
    gridLocked: false,
    progress: startProgress,
    previousProgress: startProgress,
    gridOffset: startsBehindLine ? -1 : 0,
    distanceAlong: 0,
    lapsCompleted: 0,
    hasStarted: !startsBehindLine,
    steering: 0,
    lateral: lane,
    ersEnergy: 100,
    drsActive: false,
    ersActive: false,
    drsAvailable: false,
    slipstreamStrength: 0,
    slipstreamTarget: null,
    dirtyAir: 0,
    pitLane: false,
    pitState: "track",
    pitRequested: false,
    pitStopRequested: false,
    pitSpeedViolation: false,
    offTrack: false,
    onCurb: false,
    sparkIntensity: 0,
    smokeIntensity: 0,
    sprayIntensity: 0,
    finished: false,
    mechanicalFault: false,
    offTrackTime: 0,
    crashIncident: false,
    bestLap: null,
    lapStartedAt: 0,
    lapTimes: [],
    overtakeLane: lane,
    overtakeTimer: 0
  };
}

function getGrip(car, trackPosition, inPitLane) {
  const compound = getTyreGrip(car.tyre, car.tyreWear, TRACK.wetness * 100);
  const dirtyPenalty = car.dirtyAir * 0.13;
  const lateral = inPitLane ? 0 : trackPosition.lateral;
  const edgePenalty = Math.max(0, Math.abs(lateral) - TRACK.width * 0.32) * 0.016;
  const aeroBonus = (getLevel(car, "aerodynamics") - 1) * 0.012 * clamp(car.speed / 80, 0, 1);
  return clamp(compound * (1 + aeroBonus - dirtyPenalty - edgePenalty), 0.35, 1.25);
}

function updateTraffic(car, cars) {
  const ownTrack = getTrackPosition(car.x, car.z);
  const forward = { x: Math.cos(car.angle), z: Math.sin(car.angle) };
  const side = { x: -forward.z, z: forward.x };
  let slipstreamStrength = 0;
  let slipstreamTarget = null;
  let dirtyAir = 0;
  let gapToCarAhead = Infinity;

  for (const other of cars) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dz = other.z - car.z;
    const ahead = dx * forward.x + dz * forward.z;
    const lateral = Math.abs(dx * side.x + dz * side.z);

    if (ahead > 7 && ahead < 95 && lateral < 15) {
      const strength = clamp((1 - ahead / 105) * (1 - lateral / 18), 0, 0.86);
      if (strength > slipstreamStrength) {
        slipstreamStrength = strength;
        slipstreamTarget = other.id;
      }
    }

    if (ahead > 0 && lateral < 10) {
      gapToCarAhead = Math.min(gapToCarAhead, ahead / Math.max(car.speed, 18));
    }

    if (ahead > -7 && ahead < 27 && lateral < 19) {
      dirtyAir = Math.max(dirtyAir, clamp((1 - Math.abs(ahead) / 32) * (1 - lateral / 22), 0, 1));
    }
  }

  car.slipstreamStrength = slipstreamStrength;
  car.slipstreamTarget = slipstreamTarget;
  car.dirtyAir = dirtyAir;
  car.lateral = ownTrack.lateral;
  car.gapToCarAhead = gapToCarAhead;
}

function updateLapProgress(car, progress, elapsedSeconds) {
  const old = car.progress;
  const crossedStartLine = old > 0.78 && progress < 0.22;

  if (crossedStartLine && car.gridOffset < 0 && !car.hasStarted) {
    car.hasStarted = true;
    car.gridOffset = 0;
    car.lapStartedAt = elapsedSeconds;
  } else if (crossedStartLine && car.speed > 5) {
    if (car.hasStarted) {
      car.lapsCompleted += 1;
      const lapTime = elapsedSeconds - car.lapStartedAt;
      if (lapTime > 0) {
        car.lapTimes.push(lapTime);
        car.bestLap = car.bestLap === null ? lapTime : Math.min(car.bestLap, lapTime);
      }
    } else {
      car.hasStarted = true;
      car.gridOffset = 0;
    }
    car.lapStartedAt = elapsedSeconds;
  }

  car.previousProgress = old;
  car.progress = progress;
  car.finished = car.lapsCompleted >= car.totalLaps;
}

export function updateCar(car, controls, deltaTime, cars, elapsedSeconds) {
  const dt = clamp(deltaTime, 0, 0.033);
  updateTraffic(car, cars);
  if (car.gridLocked) {
    car.speed = 0;
    car.steering = 0;
    car.drsActive = false;
    car.ersActive = false;
    car.rpm += ((controls.throttle ? 12500 : 1300) - car.rpm) * clamp(dt * 5, 0, 1);
    return;
  }

  let trackPosition = getTrackPosition(car.x, car.z);
  if (car.pitRequested && car.pitState === "track" && isPitEntryWindow(trackPosition.progress)) {
    car.pitState = "entry";
    car.pitRequested = false;
  }
  const routeName = car.pitState === "entry" ? "entry"
    : car.pitState === "exit" ? "exit"
      : car.pitState === "lane" || car.pitState === "laneExit" ? "lane"
        : null;
  const routePosition = routeName ? getPitRoutePosition(car.x, car.z, routeName) : null;
  const pitPosition = getPitLanePosition(car.x, car.z);
  const inPitRoute = Boolean(routeName || car.pitState === "box");
  const onTrack = Math.abs(trackPosition.lateral) <= TRACK.width / 2 + 11;
  const grip = getGrip(car, trackPosition, inPitRoute);
  if (car.pitState === "box") {
    car.speed = 0;
    car.steering = 0;
    car.ersActive = false;
    car.pitLane = true;
    car.pitSpeedViolation = false;
    car.pitStopRequested = true;
    car.rpm = 1300;
    return;
  }
  const edgeDistance = Math.abs(trackPosition.lateral);
  const drsAvailable = isInDrsZone(trackPosition.progress)
    && !inPitRoute
    && TRACK.wetness < 0.2
    && car.gapToCarAhead < 1;
  const drsActive = Boolean(controls.drs && drsAvailable);
  const useErs = Boolean(controls.ers && car.ersEnergy > 0.5);
  const motorLevel = getLevel(car, "powerUnit");
  const chassisLevel = getLevel(car, "chassis");
  const reliabilityLevel = getLevel(car, "reliability");
  const maximumSpeed = 94 + (motorLevel - 1) * 0.75;
  const speedRatio = clamp(car.speed / maximumSpeed, 0, 1);
  const slipstreamBoost = car.slipstreamStrength * 7.5;

  car.drsAvailable = drsAvailable;
  car.drsActive = drsActive;
  car.ersActive = useErs;
  car.pitLane = inPitRoute;
  car.offTrack = !onTrack && !inPitRoute;
  car.offTrackTime = car.offTrack ? car.offTrackTime + dt : 0;
  if (car.offTrackTime >= 2.5) car.crashIncident = true;
  car.onCurb = edgeDistance >= TRACK.width / 2 - 2.5
    && edgeDistance <= TRACK.width / 2 + 3.5;
  car.sparkIntensity = clamp((car.speed - 48) / 42, 0, 1) * (car.onCurb ? 1 : 0.08);
  car.smokeIntensity = clamp(
    Math.abs(steerValue(controls.steer)) * speedRatio * 0.65
      + (controls.brake ? speedRatio * 0.45 : 0)
      + (car.offTrack ? 0.2 : 0),
    0,
    1
  );
  car.sprayIntensity = TRACK.wetness > 0.08
    ? clamp(car.speed / 75, 0, 1) * TRACK.wetness
    : 0;
  if (!car.mechanicalFault
      && Math.random() < Math.max(0, 10 - reliabilityLevel) * 0.000012 * dt) {
    car.mechanicalFault = true;
  }

  if (controls.brake) {
    const brakeForce = 58 + 12 * speedRatio * speedRatio;
    car.speed -= brakeForce * dt;
  } else if (controls.throttle) {
    const enginePower = (
      31
      + (motorLevel - 1) * 0.65
      + (drsActive ? 7 + (getLevel(car, "aerodynamics") - 1) * 0.4 : 0)
      + (useErs ? 10 : 0)
      + slipstreamBoost
    ) * (car.mechanicalFault ? 0.72 : 1);
    car.speed += enginePower * grip * dt;
  } else {
    car.speed -= (4.8 + speedRatio * 4.5) * dt;
  }

  const drag = car.speed * car.speed * (drsActive ? 0.0015 : 0.00205);
  car.speed -= drag * dt;
  if (!onTrack && !inPitRoute) car.speed -= (8 + (car.offTrack ? 16 : 0)) * dt;
  const pitSpeedLimit = TRACK.pitSpeedLimit / 3.6;
  car.pitSpeedViolation = inPitRoute && car.speed > pitSpeedLimit + 1 / 3.6;
  if (inPitRoute) car.speed = Math.min(car.speed, pitSpeedLimit);
  const speedLimit = (drsActive ? 101 : 94) + (motorLevel - 1) * 0.75;
  car.speed = clamp(car.speed, 0, speedLimit);

  let steering = clamp(controls.steer || 0, -1, 1);
  if (routePosition) {
    const lookAhead = clamp((car.speed * 0.72) / Math.max(1, routePosition.length), 0.014, 0.075);
    const target = getPitRouteTarget(routeName, routePosition.progress + lookAhead);
    const targetAngle = Math.atan2(target.z - car.z, target.x - car.x);
    steering = clamp(angleDifference(targetAngle, car.angle) * 1.8, -1, 1);
  }
  const brakingGrip = controls.brake ? 1 + speedRatio * 0.12 : 1;
  const turnRate = (0.34 + (1 - speedRatio) * 0.78)
    * (1 + (chassisLevel - 1) * 0.015)
    * grip
    * brakingGrip;
  car.steering = steering;
  car.angle += steering * turnRate * dt;
  car.angle = Math.atan2(Math.sin(car.angle), Math.cos(car.angle));

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.z += Math.sin(car.angle) * car.speed * dt;
  if (routeName) {
    const updatedRoute = getPitRoutePosition(car.x, car.z, routeName);
    const boundary = PIT_LANE.width / 2 - 2.4;
    if (Math.abs(updatedRoute.lateral) > boundary) {
      const correction = updatedRoute.lateral - Math.sign(updatedRoute.lateral) * boundary;
      car.x -= updatedRoute.normal.x * correction;
      car.z -= updatedRoute.normal.z * correction;
      car.speed = Math.max(0, car.speed - 12 * dt);
    }

    if (car.pitState === "entry" && (
      updatedRoute.progress >= 0.985
      || pitPosition.distance <= PIT_LANE.width / 2 + 2
    )) {
      car.pitState = "lane";
    } else if (car.pitState === "lane" && pitPosition.progress >= PIT_LANE.boxProgress
        && pitPosition.distance <= PIT_LANE.width / 2 + 2) {
      car.pitState = "box";
      car.pitStopRequested = true;
      car.speed = 0;
    } else if (car.pitState === "laneExit" && pitPosition.progress >= 0.965) {
      car.pitState = "exit";
    } else if (car.pitState === "exit" && updatedRoute.progress >= 0.985) {
      car.pitState = "track";
      car.pitLane = false;
    }
  }
  const baseWear = updateTyreWear(
    car.tyre,
    car.tyreWear,
    dt,
    car.speed,
    steering,
    Boolean(controls.brake),
    TRACK.wetness * 100
  );
  const wearFactor = 1 - (chassisLevel - 1) * 0.035;
  car.tyreWear = clamp(car.tyreWear + (baseWear - car.tyreWear) * wearFactor, 0, 100);

  if (useErs) {
    car.ersEnergy = Math.max(0, car.ersEnergy - (25 - (motorLevel - 1) * 1.1) * dt);
  } else {
    car.ersEnergy = Math.min(100, car.ersEnergy + (5.5 + (motorLevel - 1) * 0.38) * dt);
  }

  const reliableSpeedLimit = car.mechanicalFault ? speedLimit * 0.82 : speedLimit;
  car.speed = Math.min(car.speed, reliableSpeedLimit);
  car.rpm = clamp(
    1300 + (car.speed / maximumSpeed) * 9200
      + (controls.throttle ? 1450 : 0)
      - (controls.brake ? 350 : 0),
    900,
    14000
  );
  const updatedPosition = getTrackPosition(car.x, car.z);
  trackPosition = updatedPosition;
  car.distanceAlong += car.speed * dt;
  updateLapProgress(car, updatedPosition.progress, elapsedSeconds);
}

function getBarrierCollisionCandidates(segments, x, z) {
  if (segments !== indexedBarrierSegments) {
    const grid = new Map();
    for (const segment of segments) {
      const broadPhaseRadius = Math.hypot(CAR_HALF_LENGTH, CAR_HALF_WIDTH)
        + segment.halfThickness;
      const minCellX = Math.floor((segment.minX - broadPhaseRadius) / BARRIER_COLLISION_CELL_SIZE);
      const maxCellX = Math.floor((segment.maxX + broadPhaseRadius) / BARRIER_COLLISION_CELL_SIZE);
      const minCellZ = Math.floor((segment.minZ - broadPhaseRadius) / BARRIER_COLLISION_CELL_SIZE);
      const maxCellZ = Math.floor((segment.maxZ + broadPhaseRadius) / BARRIER_COLLISION_CELL_SIZE);
      const entry = { segment, broadPhaseRadius };

      for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
        for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ += 1) {
          const key = `${cellX},${cellZ}`;
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(entry);
        }
      }
    }
    indexedBarrierSegments = segments;
    barrierCollisionGrid = grid;
  }

  const cellX = Math.floor(x / BARRIER_COLLISION_CELL_SIZE);
  const cellZ = Math.floor(z / BARRIER_COLLISION_CELL_SIZE);
  return barrierCollisionGrid.get(`${cellX},${cellZ}`) || [];
}

function resolveBarrierCollisions(cars) {
  const segments = getBarrierCollisionSegments();
  if (!segments.length) return;

  for (const car of cars) {
    if (car.gridLocked || car.finished || !Number.isFinite(car.x) || !Number.isFinite(car.z)) continue;

    for (let pass = 0; pass < 2; pass += 1) {
      let collisionResolved = false;
      const candidates = getBarrierCollisionCandidates(segments, car.x, car.z);
      if (!candidates.length) break;
      const forwardX = Math.cos(car.angle);
      const forwardZ = Math.sin(car.angle);
      const sideX = -forwardZ;
      const sideZ = forwardX;

      for (const { segment, broadPhaseRadius } of candidates) {
        if (car.x < segment.minX - broadPhaseRadius
            || car.x > segment.maxX + broadPhaseRadius
            || car.z < segment.minZ - broadPhaseRadius
            || car.z > segment.maxZ + broadPhaseRadius) continue;
        if (Number.isFinite(car.y)) {
          const carHalfHeight = Number.isFinite(car.collisionHalfHeight)
            ? car.collisionHalfHeight
            : 1;
          if (car.y + carHalfHeight < segment.baseY
              || car.y - carHalfHeight > segment.baseY + segment.height) continue;
        }

        const segmentX = segment.endX - segment.startX;
        const segmentZ = segment.endZ - segment.startZ;
        const segmentLengthSquared = segmentX * segmentX + segmentZ * segmentZ;
        const projection = clamp(
          ((car.x - segment.startX) * segmentX + (car.z - segment.startZ) * segmentZ)
            / segmentLengthSquared,
          0,
          1
        );
        const closestX = segment.startX + segmentX * projection;
        const closestZ = segment.startZ + segmentZ * projection;
        const separationX = car.x - closestX;
        const separationZ = car.z - closestZ;
        const distance = Math.hypot(separationX, separationZ);
        const normalX = distance > 1e-5 ? separationX / distance : segment.inwardX;
        const normalZ = distance > 1e-5 ? separationZ / distance : segment.inwardZ;
        const forwardProjection = forwardX * normalX + forwardZ * normalZ;
        const sideProjection = sideX * normalX + sideZ * normalZ;
        const carExtent = CAR_HALF_LENGTH * Math.abs(forwardProjection)
          + CAR_HALF_WIDTH * Math.abs(sideProjection);
        const collisionRadius = segment.halfThickness + carExtent;
        const penetration = collisionRadius - distance;
        if (penetration <= 0) continue;

        car.x += normalX * (penetration + 0.001);
        car.z += normalZ * (penetration + 0.001);
        const velocityX = Math.cos(car.angle) * car.speed;
        const velocityZ = Math.sin(car.angle) * car.speed;
        const inwardSpeed = velocityX * normalX + velocityZ * normalZ;
        if (inwardSpeed < 0) {
          const slidingVelocityX = velocityX - normalX * inwardSpeed;
          const slidingVelocityZ = velocityZ - normalZ * inwardSpeed;
          car.speed = Math.hypot(slidingVelocityX, slidingVelocityZ);
          if (car.speed > 1e-5) car.angle = Math.atan2(slidingVelocityZ, slidingVelocityX);
        }
        collisionResolved = true;
      }

      if (!collisionResolved) break;
    }
  }
}

export function resolveCarCollisions(cars, elapsedSeconds) {
  resolveBarrierCollisions(cars);
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < COLLISION_GRACE_SECONDS) return;

  for (let firstIndex = 0; firstIndex < cars.length; firstIndex += 1) {
    const first = cars[firstIndex];
    if (first.pitState && first.pitState !== "track") continue;
    if (first.finished || !Number.isFinite(first.x) || !Number.isFinite(first.z)) continue;
    const firstCos = Math.cos(first.angle);
    const firstSin = Math.sin(first.angle);

    for (let secondIndex = firstIndex + 1; secondIndex < cars.length; secondIndex += 1) {
      const second = cars[secondIndex];
      if (second.pitState && second.pitState !== "track") continue;
      if (second.finished || !Number.isFinite(second.x) || !Number.isFinite(second.z)) continue;
      const dx = second.x - first.x;
      const dz = second.z - first.z;
      if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
      const secondCos = Math.cos(second.angle);
      const secondSin = Math.sin(second.angle);
      let minimumOverlap = getCollisionOverlap(
        firstCos, firstSin, dx, dz, firstCos, firstSin, secondCos, secondSin
      );
      let axisX = firstCos;
      let axisZ = firstSin;
      if (minimumOverlap <= 0) continue;

      let overlap = getCollisionOverlap(
        -firstSin, firstCos, dx, dz, firstCos, firstSin, secondCos, secondSin
      );
      if (overlap <= 0) continue;
      if (overlap < minimumOverlap) {
        minimumOverlap = overlap;
        axisX = -firstSin;
        axisZ = firstCos;
      }

      overlap = getCollisionOverlap(
        secondCos, secondSin, dx, dz, firstCos, firstSin, secondCos, secondSin
      );
      if (overlap <= 0) continue;
      if (overlap < minimumOverlap) {
        minimumOverlap = overlap;
        axisX = secondCos;
        axisZ = secondSin;
      }

      overlap = getCollisionOverlap(
        -secondSin, secondCos, dx, dz, firstCos, firstSin, secondCos, secondSin
      );
      if (overlap <= 0) continue;
      if (overlap < minimumOverlap) {
        minimumOverlap = overlap;
        axisX = -secondSin;
        axisZ = secondCos;
      }

      const projectedDistance = dx * axisX + dz * axisZ;
      const direction = projectedDistance === 0
        ? 1
        : Math.sign(projectedDistance);
      const separation = minimumOverlap * 0.5 + 0.001;
      first.x -= axisX * separation * direction;
      first.z -= axisZ * separation * direction;
      second.x += axisX * separation * direction;
      second.z += axisZ * separation * direction;
    }
  }
}

function steerValue(value) {
  return Number.isFinite(value) ? value : 0;
}

export function getAiControls(
  car,
  cars,
  deltaTime,
  elapsedSeconds = COLLISION_GRACE_SECONDS,
  difficulty = "competitive"
) {
  const dt = clamp(deltaTime, 0, 0.033);
  const tuning = AI_DIFFICULTY_TUNING[difficulty] || DEFAULT_AI_TUNING;
  const trackPosition = getTrackPosition(car.x, car.z);
  const speed = car.speed;
  const lookahead = 19 + speed * 0.62;
  const targetProgress = wrapProgress(trackPosition.progress + lookahead / TRACK.length);
  const target = getTrackPointAt(targetProgress);
  const current = getTrackPointAt(trackPosition.progress);
  let targetLane = car.overtakeLane;
  car.overtakeTimer = Math.max(0, car.overtakeTimer - dt);
  if (car.overtakeTimer === 0) {
    car.overtakeLane = 0;
    targetLane = 0;
  }

  if (elapsedSeconds >= COLLISION_GRACE_SECONDS) {
    for (const other of cars) {
      if (other === car || other.finished) continue;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const ahead = dx * Math.cos(car.angle) + dz * Math.sin(car.angle);
      const side = dx * -Math.sin(car.angle) + dz * Math.cos(car.angle);

      if (ahead > 0 && ahead < 32 && Math.abs(side) < 11 && car.overtakeTimer <= 0) {
        const preferLeft = side > 0 ? -1 : 1;
        targetLane = preferLeft * 5.6;
        car.overtakeLane = targetLane;
        car.overtakeTimer = 1.1 + (1 - car.skill) * 1.2;
        break;
      }
    }
  }

  const targetPoint = target.center.clone().addScaledVector(target.normal, targetLane);
  const desiredAngle = Math.atan2(targetPoint.z - car.z, targetPoint.x - car.x);
  const error = angleDifference(desiredAngle, car.angle);
  const steer = clamp(error * tuning.steering + trackPosition.lateral * -0.035, -1, 1);

  const headingChange = Math.abs(Math.atan2(
    current.flatTangent.x * target.flatTangent.z - current.flatTangent.z * target.flatTangent.x,
    current.flatTangent.x * target.flatTangent.x + current.flatTangent.z * target.flatTangent.z
  ));
  const targetSpeed = clamp(
    (88 - headingChange * 48)
      * car.skill
      * tuning.pace
      * (1 + (getLevel(car, "aerodynamics") - 1) * 0.008),
    37,
    88 + (getLevel(car, "powerUnit") - 1) * 0.65
  );
  const throttle = speed < targetSpeed;
  const brake = speed > targetSpeed + 5;

  return {
    steer,
    throttle,
    brake,
    drs: car.drsAvailable && speed > 30,
    ers: car.ersEnergy > 25 && (speed < targetSpeed - 10 || car.slipstreamStrength > 0.2)
  };
}
