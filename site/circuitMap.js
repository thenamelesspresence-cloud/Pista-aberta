(function (global) {
  "use strict";

  const CARTO_DARK_NOLABELS_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json";
  const CARTO_FALLBACK_STYLE = {
    version: 8,
    sources: {
      "carto-dark-nolabels": {
        type: "raster",
        tiles: [
          "https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}@2x.png",
          "https://b.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}@2x.png",
          "https://c.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}@2x.png"
        ],
        tileSize: 256
      }
    },
    layers: [
      {
        id: "carto-dark-nolabels-layer",
        type: "raster",
        source: "carto-dark-nolabels",
        minzoom: 0,
        maxzoom: 20
      }
    ]
  };

  const ALIGN_STORAGE_PREFIX = "pistaAberta:circuitAlign:";
  const CARDS_STORAGE_KEY = "pistaAberta:showTelemetryCards";
  const SECTOR_COLORS = {
    1: "#FF2A2A",
    2: "#00C8FF",
    3: "#FACC15"
  };

  function loadShowTelemetryCards() {
    try {
      const saved = localStorage.getItem(CARDS_STORAGE_KEY);
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  }

  let map = null;
  let mapReady = false;
  let containerEl = null;
  let colorMode = "speed"; // "speed" | "sectors"
  let is3DView = true;
  let showTelemetryCards = loadShowTelemetryCards();
  let currentCircuitConfig = null;
  let currentSessionInfo = null;
  let currentCircuitKey = "default";
  let currentRawBounds = null;
  let autoCalibration = { rotation: 0, flipY: false, gpsBounds: null };
  let fineTuning = { offsetLat: 0, offsetLon: 0, rotation: 0, scale: 1 };
  let currentTelemetry = null;
  let currentBacingerCoords = null;
  let currentTrackStatus = { raceControlState: "green", sectorFlagStates: {} };
  let flagPulseTimer = null;
  let flagPulsePhase = false;

  let driverMarkers = new Map();
  let drsMarkers = [];
  let telemetryCardMarkers = [];
  let startFinishMarker = null;
  let safetyCarMarker = null;
  let onDriverFocusCallback = null;
  let onStateChangeCallback = null;
  let pendingDataRefresh = false;

  function safeColor(value) {
    const c = String(value || "").trim();
    if (/^#[0-9a-f]{6}$/i.test(c)) return c;
    if (/^[0-9a-f]{6}$/i.test(c)) return `#${c}`;
    return "#00C8FF";
  }

  function speedToNeonColor(norm) {
    const t = Math.max(0, Math.min(1, Number(norm) || 0));
    let r, g, b;
    if (t < 0.45) {
      const k = t / 0.45;
      // Cyan (#00C8FF) -> Warm Gold (#FACC15)
      r = Math.round(0 + (250 - 0) * k);
      g = Math.round(200 + (204 - 200) * k);
      b = Math.round(255 + (21 - 255) * k);
    } else {
      const k = (t - 0.45) / 0.55;
      // Warm Gold (#FACC15) -> Neon Red (#FF2424)
      r = Math.round(250 + (255 - 250) * k);
      g = Math.round(204 + (36 - 204) * k);
      b = Math.round(21 + (36 - 21) * k);
    }
    return `rgb(${r}, ${g}, ${b})`;
  }

  function getFineTuningStorageKey(circuitKey) {
    return `${ALIGN_STORAGE_PREFIX}${circuitKey || "default"}`;
  }

  function loadFineTuning(circuitKey) {
    const defaults = { offsetLat: 0, offsetLon: 0, rotation: 0, scale: 1 };
    try {
      const raw = localStorage.getItem(getFineTuningStorageKey(circuitKey));
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        offsetLat: Number.isFinite(Number(parsed.offsetLat)) ? Number(parsed.offsetLat) : 0,
        offsetLon: Number.isFinite(Number(parsed.offsetLon)) ? Number(parsed.offsetLon) : 0,
        rotation: Number.isFinite(Number(parsed.rotation)) ? Number(parsed.rotation) : 0,
        scale: Number.isFinite(Number(parsed.scale)) ? Math.max(0.5, Math.min(1.8, Number(parsed.scale))) : 1
      };
    } catch {
      return defaults;
    }
  }

  function saveFineTuning(circuitKey, values) {
    try {
      localStorage.setItem(getFineTuningStorageKey(circuitKey), JSON.stringify(values));
    } catch {
      // ignore storage quota errors
    }
  }

  function computeCoordsBounds(coords) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < coords.length; i += 1) {
      const x = Number(coords[i][0]);
      const y = Number(coords[i][1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return null;
    return [minX, minY, maxX, maxY];
  }

  function resamplePolyline(points, targetCount) {
    if (!Array.isArray(points) || points.length < 2) return points || [];
    const cum = [0];
    for (let i = 1; i < points.length; i += 1) {
      cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }
    const total = cum[cum.length - 1] || 1;
    const out = [];
    let segIdx = 0;
    for (let k = 0; k < targetCount; k += 1) {
      const target = (k / Math.max(1, targetCount - 1)) * total;
      while (segIdx < cum.length - 2 && cum[segIdx + 1] < target) segIdx += 1;
      const segLen = cum[segIdx + 1] - cum[segIdx] || 1;
      const t = Math.max(0, Math.min(1, (target - cum[segIdx]) / segLen));
      out.push([
        points[segIdx][0] + (points[segIdx + 1][0] - points[segIdx][0]) * t,
        points[segIdx][1] + (points[segIdx + 1][1] - points[segIdx][1]) * t
      ]);
    }
    return out;
  }

  // Normaliza coordenadas cartesianas da OpenF1 e encontra alinhamento ótimo com GPS reais
  function calibrateAlignment(rawLocations, circuitConfig, bacingerCoords) {
    const rawPts = (rawLocations || []).map(p => [Number(p.x), Number(p.y)]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
    const rawBounds = computeCoordsBounds(rawPts);
    currentRawBounds = rawBounds;

    const gpsBounds = (bacingerCoords?.length >= 10 && computeCoordsBounds(bacingerCoords))
      || circuitConfig?.gpsBounds
      || null;

    if (!rawBounds || !gpsBounds) {
      autoCalibration = { rotation: 0, flipY: false, gpsBounds };
      return;
    }

    if (!bacingerCoords || bacingerCoords.length < 15) {
      autoCalibration = { rotation: 0, flipY: false, gpsBounds };
      return;
    }

    const [minLon, minLat, maxLon, maxLat] = gpsBounds;
    const centerLat = (minLat + maxLat) / 2;
    const cosLat = Math.cos((centerLat * Math.PI) / 180) || 1;

    // Converte Bacinger GPS para espaço métrico centrado
    const gpsSample = resamplePolyline(bacingerCoords, 90);
    const cLon = (minLon + maxLon) / 2;
    const cLat = (minLat + maxLat) / 2;
    const gpsMetric = gpsSample.map(([lon, lat]) => [
      (lon - cLon) * cosLat * 111320,
      (lat - cLat) * 111320
    ]);
    const gpsMetricBounds = computeCoordsBounds(gpsMetric);
    if (!gpsMetricBounds) {
      autoCalibration = { rotation: 0, flipY: false, gpsBounds };
      return;
    }
    const gpsW = gpsMetricBounds[2] - gpsMetricBounds[0] || 1;
    const gpsH = gpsMetricBounds[3] - gpsMetricBounds[1] || 1;

    const rawSample = resamplePolyline(rawPts, 90);
    const rCx = (rawBounds[0] + rawBounds[2]) / 2;
    const rCy = (rawBounds[1] + rawBounds[3]) / 2;

    const scoreCandidate = (angleDeg, flipY) => {
      const rad = (angleDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rot = rawSample.map(([x, y]) => {
        const dx = x - rCx;
        const dy = flipY ? -(y - rCy) : (y - rCy);
        return [dx * cos - dy * sin, dx * sin + dy * cos];
      });
      const rBounds = computeCoordsBounds(rot);
      if (!rBounds) return Infinity;
      const rW = rBounds[2] - rBounds[0] || 1;
      const rH = rBounds[3] - rBounds[1] || 1;
      const rMidX = (rBounds[0] + rBounds[2]) / 2;
      const rMidY = (rBounds[1] + rBounds[3]) / 2;
      const scale = Math.min(gpsW / rW, gpsH / rH);
      const mapped = rot.map(([rx, ry]) => [
        (rx - rMidX) * scale,
        (ry - rMidY) * scale
      ]);

      let err = 0;
      for (let i = 0; i < mapped.length; i += 1) {
        const mx = mapped[i][0];
        const my = mapped[i][1];
        let best = Infinity;
        for (let j = 0; j < gpsMetric.length; j += 1) {
          const d2 = (mx - gpsMetric[j][0]) ** 2 + (my - gpsMetric[j][1]) ** 2;
          if (d2 < best) best = d2;
        }
        err += best;
      }
      return err / mapped.length;
    };

    let bestScore = Infinity;
    let bestAngle = 0;
    let bestFlip = false;

    for (const flip of [false, true]) {
      for (let deg = 0; deg < 360; deg += 5) {
        const s = scoreCandidate(deg, flip);
        if (s < bestScore) {
          bestScore = s;
          bestAngle = deg;
          bestFlip = flip;
        }
      }
    }
    // Refinamento de 1 grau
    for (let deg = bestAngle - 4; deg <= bestAngle + 4; deg += 1) {
      const s = scoreCandidate(deg, bestFlip);
      if (s < bestScore) {
        bestScore = s;
        bestAngle = ((deg % 360) + 360) % 360;
      }
    }

    autoCalibration = {
      rotation: bestAngle,
      flipY: bestFlip,
      gpsBounds
    };
  }

  function buildProjectionFn() {
    const gpsBounds = autoCalibration.gpsBounds || currentCircuitConfig?.gpsBounds;
    const rawBounds = currentRawBounds;
    if (!gpsBounds || !rawBounds) return null;

    const [minLon, minLat, maxLon, maxLat] = gpsBounds;
    const [minX, minY, maxX, maxY] = rawBounds;
    const centerLon = (minLon + maxLon) / 2;
    const centerLat = (minLat + maxLat) / 2;
    const cosLat = Math.cos((centerLat * Math.PI) / 180) || 1;

    const gpsMetersW = (maxLon - minLon) * cosLat * 111320;
    const gpsMetersH = (maxLat - minLat) * 111320;

    const totalRotDeg = (autoCalibration.rotation || 0) + (fineTuning.rotation || 0);
    const rad = (totalRotDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const flipY = Boolean(autoCalibration.flipY);

    const rCx = (minX + maxX) / 2;
    const rCy = (minY + maxY) / 2;

    // Calcula limites após rotação para encaixe proporcional exato
    const corners = [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY]
    ].map(([x, y]) => {
      const dx = x - rCx;
      const dy = flipY ? -(y - rCy) : (y - rCy);
      return [dx * cos - dy * sin, dx * sin + dy * cos];
    });
    const rotBounds = computeCoordsBounds(corners) || [-1, -1, 1, 1];
    const rawW = rotBounds[2] - rotBounds[0] || 1;
    const rawH = rotBounds[3] - rotBounds[1] || 1;
    const mPerUnit = Math.min(gpsMetersW / rawW, gpsMetersH / rawH) * (fineTuning.scale || 1);

    const lonOffset = fineTuning.offsetLon || 0;
    const latOffset = fineTuning.offsetLat || 0;

    return function projectPoint(x, y) {
      const nx = Number(x);
      const ny = Number(y);
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
      const dx = nx - rCx;
      const dy = flipY ? -(ny - rCy) : (ny - rCy);
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      const lon = centerLon + lonOffset + (rx * mPerUnit) / (111320 * cosLat);
      const lat = centerLat + latOffset + (ry * mPerUnit) / 111320;
      return [lon, lat];
    };
  }

  function interpolateAtTime(sortedSamples, t, fields) {
    if (!sortedSamples || !sortedSamples.length) return null;
    let lo = 0;
    let hi = sortedSamples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sortedSamples[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    const after = sortedSamples[lo];
    const before = sortedSamples[Math.max(0, lo - 1)];
    if (!before || !after || after.t === before.t) {
      const pick = after || before;
      const out = {};
      fields.forEach(f => { out[f] = pick[f]; });
      return out;
    }
    const frac = Math.max(0, Math.min(1, (t - before.t) / (after.t - before.t)));
    const out = {};
    fields.forEach(f => {
      out[f] = before[f] + (after[f] - before[f]) * frac;
    });
    return out;
  }

  function generateSparklineSvg(values, strokeColor) {
    if (!Array.isArray(values) || values.length < 2) {
      return `<svg viewBox="0 0 112 28" class="telemetry-sparkline" aria-hidden="true"><path d="M2 18 L110 18" stroke="${strokeColor}" stroke-width="1.6" fill="none" opacity="0.5"/></svg>`;
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const w = 112;
    const h = 28;
    const padY = 4;
    const pts = values.map((v, i) => {
      const x = 2 + (i / (values.length - 1)) * (w - 4);
      const y = h - padY - ((v - min) / span) * (h - padY * 2);
      return [x, y];
    });
    const d = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    const areaD = `${d} L${pts[pts.length - 1][0].toFixed(1)} ${h} L${pts[0][0].toFixed(1)} ${h} Z`;
    const last = pts[pts.length - 1];
    return `
      <svg viewBox="0 0 ${w} ${h}" class="telemetry-sparkline" aria-hidden="true">
        <path d="${areaD}" fill="${strokeColor}" opacity="0.16"></path>
        <path d="${d}" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"></path>
        <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.6" fill="${strokeColor}"></circle>
      </svg>
    `;
  }

  function buildTelemetryFeatures(telemetry, laps, drivers) {
    const projectFn = buildProjectionFn();
    const locations = (telemetry?.locations || []).slice().sort((a, b) => a.t - b.t);
    const carData = (telemetry?.carData || []).slice().sort((a, b) => a.t - b.t);

    let trackPoints = [];
    if (locations.length >= 15 && projectFn) {
      trackPoints = locations
        .map(loc => {
          const gps = projectFn(loc.x, loc.y);
          if (!gps) return null;
          const car = carData.length ? interpolateAtTime(carData, loc.t, ["s", "drs"]) : null;
          return {
            t: loc.t,
            lon: gps[0],
            lat: gps[1],
            speed: car ? Math.round(car.s) : null,
            drs: car ? Math.round(car.drs) : 0
          };
        })
        .filter(Boolean);
    } else if (currentBacingerCoords && currentBacingerCoords.length >= 15) {
      trackPoints = currentBacingerCoords.map(([lon, lat], i) => ({
        t: i * 1000,
        lon,
        lat,
        speed: null,
        drs: 0
      }));
    }

    if (trackPoints.length < 10) return null;

    // Calcula limites de velocidade para gradiente neon
    const speeds = trackPoints.map(p => p.speed).filter(s => Number.isFinite(s) && s > 0);
    const minSpeed = speeds.length ? Math.min(...speeds) : 80;
    const maxSpeed = speeds.length ? Math.max(...speeds) : 330;
    const speedSpan = Math.max(40, maxSpeed - minSpeed);

    // Determina divisões dos Setores 1, 2 e 3
    let idx1 = Math.floor(trackPoints.length / 3);
    let idx2 = Math.floor((2 * trackPoints.length) / 3);
    const s1Dur = Number(telemetry?.lapSectors?.[0]);
    const s2Dur = Number(telemetry?.lapSectors?.[1]);
    const s3Dur = Number(telemetry?.lapSectors?.[2]);
    if (s1Dur > 0 && s2Dur > 0 && s3Dur > 0 && Number.isFinite(telemetry?.lapStartMs)) {
      const endS1 = telemetry.lapStartMs + s1Dur * 1000;
      const endS2 = endS1 + s2Dur * 1000;
      const found1 = trackPoints.findIndex(p => p.t >= endS1);
      const found2 = trackPoints.findIndex(p => p.t >= endS2);
      if (found1 > 2 && found2 > found1 + 2 && found2 < trackPoints.length - 2) {
        idx1 = found1;
        idx2 = found2;
      }
    }

    // Constrói segmentos GeoJSON coloridos dinamicamente por velocidade e por setor
    const closedPoints = [...trackPoints, trackPoints[0]];
    const segmentFeatures = [];
    for (let i = 0; i < closedPoints.length - 1; i += 1) {
      const a = closedPoints[i];
      const b = closedPoints[i + 1];
      const sector = i < idx1 ? 1 : i < idx2 ? 2 : 3;
      const avgSpeed = Number.isFinite(a.speed) && Number.isFinite(b.speed)
        ? (a.speed + b.speed) / 2
        : (a.speed ?? b.speed ?? 180);
      const normSpeed = speeds.length
        ? (avgSpeed - minSpeed) / speedSpan
        : (sector === 1 ? 0.78 : sector === 2 ? 0.35 : 0.62);

      const sectorState = currentTrackStatus.raceControlState === "red"
        ? "red"
        : currentTrackStatus.sectorFlagStates?.[String(sector)] || "normal";

      let sectorColor = SECTOR_COLORS[sector];
      let speedColor = speedToNeonColor(normSpeed);

      if (sectorState === "red") {
        sectorColor = flagPulsePhase ? "#FF302A" : "#991111";
        speedColor = sectorColor;
      } else if (sectorState === "yellow") {
        sectorColor = flagPulsePhase ? "#FFE600" : "#998500";
        speedColor = sectorColor;
      }

      segmentFeatures.push({
        type: "Feature",
        properties: {
          sector,
          speed: Math.round(avgSpeed),
          activeColor: colorMode === "sectors" ? sectorColor : speedColor
        },
        geometry: {
          type: "LineString",
          coordinates: [
            [a.lon, a.lat],
            [b.lon, b.lat]
          ]
        }
      });
    }

    // Calcula Zonas de DRS a partir do campo `drs` de /car_data
    const drsFeatures = [];
    const drsLabels = [];
    if (carData.length && locations.length && projectFn) {
      const activeRuns = [];
      let currentRun = [];
      for (let i = 0; i < trackPoints.length; i += 1) {
        const pt = trackPoints[i];
        const drsVal = Number(pt.drs);
        const isDrsOpen = drsVal >= 10; // OpenF1: 10, 12, 14 = DRS ativo
        if (isDrsOpen) {
          currentRun.push(pt);
        } else if (currentRun.length) {
          if (currentRun.length >= 3) activeRuns.push(currentRun);
          currentRun = [];
        }
      }
      if (currentRun.length >= 3) activeRuns.push(currentRun);

      // Funde hiatos muito curtos (< 2.5s) entre amostras DRS
      const mergedRuns = [];
      for (const run of activeRuns) {
        const prev = mergedRuns[mergedRuns.length - 1];
        if (prev && run[0].t - prev[prev.length - 1].t < 2500) {
          prev.push(...run);
        } else {
          mergedRuns.push([...run]);
        }
      }

      const centerLat = trackPoints.reduce((acc, p) => acc + p.lat, 0) / trackPoints.length;
      const cosLat = Math.cos((centerLat * Math.PI) / 180) || 1;
      const offsetMeters = 18;

      mergedRuns.forEach((run, runIdx) => {
        if (run.length < 3) return;
        const offsetCoords = run.map((pt, i) => {
          const pPrev = run[Math.max(0, i - 1)];
          const pNext = run[Math.min(run.length - 1, i + 1)];
          const dx = (pNext.lon - pPrev.lon) * cosLat * 111320;
          const dy = (pNext.lat - pPrev.lat) * 111320;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          return [
            pt.lon + (nx * offsetMeters) / (111320 * cosLat),
            pt.lat + (ny * offsetMeters) / 111320
          ];
        });
        drsFeatures.push({
          type: "Feature",
          properties: { zone: runIdx + 1 },
          geometry: { type: "LineString", coordinates: offsetCoords }
        });
        const midCoord = offsetCoords[Math.floor(offsetCoords.length / 2)];
        drsLabels.push({ zone: runIdx + 1, coord: midCoord });
      });
    }

    // Calcula estatísticas dos cartões flutuantes (SECTOR 1, 2, 3 e SPEED TRAP)
    const driverMap = new Map((drivers || []).map(d => [String(d.driver_number), d]));
    const bestSectorStats = [1, 2, 3].map(num => {
      const field = `duration_sector_${num}`;
      const best = (laps || [])
        .filter(l => Number(l[field]) > 5)
        .sort((a, b) => Number(a[field]) - Number(b[field]))[0];
      const driver = best ? driverMap.get(String(best.driver_number)) : null;
      return {
        sector: num,
        time: best ? Number(best[field]).toFixed(3) : null,
        code: driver?.name_acronym || (best ? `#${best.driver_number}` : "")
      };
    });

    const sampleSlice = (arr, start, end) => {
      const sub = arr.slice(start, end).map(p => p.speed).filter(Number.isFinite);
      if (sub.length <= 18) return sub;
      const step = sub.length / 18;
      return Array.from({ length: 18 }, (_, i) => sub[Math.floor(i * step)]);
    };

    const s1Mid = trackPoints[Math.floor(idx1 * 0.5)] || trackPoints[0];
    const s2Mid = trackPoints[Math.floor((idx1 + idx2) * 0.5)] || trackPoints[idx1];
    const s3Mid = trackPoints[Math.floor((idx2 + trackPoints.length) * 0.5)] || trackPoints[idx2];

    // Speed Trap: ponto de velocidade máxima da volta + melhor st_speed da sessão
    let maxIdx = 0;
    let peakLapSpeed = -1;
    for (let i = 0; i < trackPoints.length; i += 1) {
      const sp = trackPoints[i].speed;
      if (Number.isFinite(sp) && sp > peakLapSpeed) {
        peakLapSpeed = sp;
        maxIdx = i;
      }
    }
    const bestTrapLap = (laps || [])
      .filter(l => Number(l.st_speed) > 100)
      .sort((a, b) => Number(b.st_speed) - Number(a.st_speed))[0];
    const trapDriver = bestTrapLap ? driverMap.get(String(bestTrapLap.driver_number)) : null;
    const trapSpeed = bestTrapLap ? Math.round(Number(bestTrapLap.st_speed)) : (peakLapSpeed > 0 ? peakLapSpeed : null);
    const trapStart = Math.max(0, maxIdx - 14);
    const trapEnd = Math.min(trackPoints.length, maxIdx + 8);
    const trapAnchor = trackPoints[maxIdx] || trackPoints[0];

    const cards = [
      {
        id: "sector-1",
        title: "SECTOR 1",
        color: SECTOR_COLORS[1],
        coord: [s1Mid.lon, s1Mid.lat],
        value: bestSectorStats[0].time ? `${bestSectorStats[0].time}s` : "--",
        sub: bestSectorStats[0].code || "S1 SPLIT",
        sparkline: sampleSlice(trackPoints, 0, idx1)
      },
      {
        id: "sector-2",
        title: "SECTOR 2",
        color: SECTOR_COLORS[2],
        coord: [s2Mid.lon, s2Mid.lat],
        value: bestSectorStats[1].time ? `${bestSectorStats[1].time}s` : "--",
        sub: bestSectorStats[1].code || "S2 SPLIT",
        sparkline: sampleSlice(trackPoints, idx1, idx2)
      },
      {
        id: "sector-3",
        title: "SECTOR 3",
        color: SECTOR_COLORS[3],
        coord: [s3Mid.lon, s3Mid.lat],
        value: bestSectorStats[2].time ? `${bestSectorStats[2].time}s` : "--",
        sub: bestSectorStats[2].code || "S3 SPLIT",
        sparkline: sampleSlice(trackPoints, idx2, trackPoints.length)
      },
      {
        id: "speed-trap",
        title: "SPEED TRAP",
        color: "#00FF85",
        coord: [trapAnchor.lon, trapAnchor.lat],
        value: trapSpeed ? `${trapSpeed} km/h` : "-- km/h",
        sub: trapDriver?.name_acronym || "PEAK SPEED",
        sparkline: sampleSlice(trackPoints, trapStart, trapEnd)
      }
    ];

    return {
      trackPoints,
      segmentGeojson: { type: "FeatureCollection", features: segmentFeatures },
      drsGeojson: { type: "FeatureCollection", features: drsFeatures },
      drsLabels,
      cards,
      startCoord: [trackPoints[0].lon, trackPoints[0].lat]
    };
  }

  function ensureMapLayers() {
    if (!map || !mapReady) return;
    if (!map.getSource("track-segments")) {
      map.addSource("track-segments", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] }
      });
    }
    if (!map.getSource("drs-zones")) {
      map.addSource("drs-zones", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] }
      });
    }

    if (!map.getLayer("track-casing")) {
      map.addLayer({
        id: "track-casing",
        type: "line",
        source: "track-segments",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#0A0F14",
          "line-width": 12,
          "line-opacity": 0.92
        }
      });
    }
    if (!map.getLayer("track-neon-glow")) {
      map.addLayer({
        id: "track-neon-glow",
        type: "line",
        source: "track-segments",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "activeColor"],
          "line-width": 16,
          "line-blur": 8,
          "line-opacity": 0.6
        }
      });
    }
    if (!map.getLayer("track-neon-core")) {
      map.addLayer({
        id: "track-neon-core",
        type: "line",
        source: "track-segments",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "activeColor"],
          "line-width": 4,
          "line-opacity": 0.98
        }
      });
    }
    if (!map.getLayer("track-neon-highlight")) {
      map.addLayer({
        id: "track-neon-highlight",
        type: "line",
        source: "track-segments",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#FFFFFF",
          "line-width": 1.1,
          "line-opacity": 0.32
        }
      });
    }
    if (!map.getLayer("drs-zones-glow")) {
      map.addLayer({
        id: "drs-zones-glow",
        type: "line",
        source: "drs-zones",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#00FF85",
          "line-width": 6,
          "line-blur": 4,
          "line-opacity": 0.5
        }
      });
    }
    if (!map.getLayer("drs-zones-line")) {
      map.addLayer({
        id: "drs-zones-line",
        type: "line",
        source: "drs-zones",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#26FF8D",
          "line-width": 2.4,
          "line-opacity": 0.95
        }
      });
    }
  }

  function clearOverlayMarkers() {
    drsMarkers.forEach(m => m.remove());
    drsMarkers = [];
    telemetryCardMarkers.forEach(m => m.remove());
    telemetryCardMarkers = [];
    if (startFinishMarker) {
      startFinishMarker.remove();
      startFinishMarker = null;
    }
  }

  function renderMapGeometry() {
    if (!map || !mapReady || !currentTelemetry) {
      pendingDataRefresh = true;
      return;
    }
    pendingDataRefresh = false;
    ensureMapLayers();

    const built = buildTelemetryFeatures(
      currentTelemetry.trackTelemetry,
      currentTelemetry.laps,
      currentTelemetry.drivers
    );
    if (!built) {
      map.getSource("track-segments")?.setData({ type: "FeatureCollection", features: [] });
      map.getSource("drs-zones")?.setData({ type: "FeatureCollection", features: [] });
      clearOverlayMarkers();
      return;
    }

    map.getSource("track-segments")?.setData(built.segmentGeojson);
    map.getSource("drs-zones")?.setData(built.drsGeojson);

    clearOverlayMarkers();

    // Marcador da Meta
    const sfEl = document.createElement("div");
    sfEl.className = "maplibre-sf-marker";
    sfEl.title = "Linha de Meta / Start-Finish";
    startFinishMarker = new global.maplibregl.Marker({ element: sfEl, anchor: "center" })
      .setLngLat(built.startCoord)
      .addTo(map);

    // Rótulos DRS ZONE
    built.drsLabels.forEach(item => {
      const el = document.createElement("div");
      el.className = "maplibre-drs-label";
      el.textContent = "DRS ZONE";
      const marker = new global.maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat(item.coord)
        .addTo(map);
      drsMarkers.push(marker);
    });

    // Cartões flutuantes de SECTOR 1, SECTOR 2, SECTOR 3 e SPEED TRAP com sparklines SVG
    const center = built.trackPoints.reduce((acc, p) => [acc[0] + p.lon, acc[1] + p.lat], [0, 0]);
    center[0] /= built.trackPoints.length;
    center[1] /= built.trackPoints.length;

    built.cards.forEach(card => {
      const dx = card.coord[0] - center[0];
      const dy = card.coord[1] - center[1];
      const placeRight = dx >= 0;
      const placeTop = dy >= 0;

      const wrapper = document.createElement("div");
      wrapper.className = `maplibre-telemetry-card ${placeRight ? "align-right" : "align-left"} ${placeTop ? "align-top" : "align-bottom"}`;
      wrapper.style.setProperty("--card-accent", card.color);
      wrapper.innerHTML = `
        <span class="telemetry-card-anchor"></span>
        <span class="telemetry-card-stem"></span>
        <div class="telemetry-card-body">
          <div class="telemetry-card-head">
            <span class="telemetry-card-title">${card.title}</span>
            <span class="telemetry-card-dot"></span>
          </div>
          <div class="telemetry-card-meta">
            <strong>${card.value}</strong>
            <span>${card.sub}</span>
          </div>
          ${generateSparklineSvg(card.sparkline, card.color)}
        </div>
      `;
      const marker = new global.maplibregl.Marker({ element: wrapper, anchor: "center" })
        .setLngLat(card.coord);
      if (showTelemetryCards) marker.addTo(map);
      telemetryCardMarkers.push(marker);
    });
  }

  function init(options = {}) {
    containerEl = options.container || document.getElementById("mapa-pista");
    onDriverFocusCallback = options.onDriverFocus || null;
    onStateChangeCallback = options.onStateChange || null;
    if (!containerEl || typeof global.maplibregl === "undefined") {
      console.warn("MapLibre GL JS não disponível.");
      return false;
    }
    if (map) return true;

    containerEl.replaceChildren();
    const initialCenter = options.center || [54.6031, 24.4695];
    const initialZoom = options.zoom || 14.5;
    const initialBearing = options.bearing ?? -25;

    let fallbackApplied = false;
    map = new global.maplibregl.Map({
      container: containerEl,
      style: CARTO_DARK_NOLABELS_STYLE,
      center: initialCenter,
      zoom: initialZoom,
      pitch: 52,
      bearing: initialBearing,
      antialias: true,
      attributionControl: false
    });

    map.on("load", () => {
      mapReady = true;
      ensureMapLayers();
      if (pendingDataRefresh || currentTelemetry) {
        renderMapGeometry();
      }
    });

    map.on("error", evt => {
      if (!fallbackApplied && evt?.error && String(evt.error.message || "").includes("style")) {
        fallbackApplied = true;
        map.setStyle(CARTO_FALLBACK_STYLE);
      }
    });

    return true;
  }

  function flyToCircuit(config) {
    if (!map || !config) return;
    const targetPitch = is3DView ? 52 : 0;
    map.easeTo({
      center: config.center,
      zoom: config.zoom || 14.5,
      bearing: config.bearing ?? -25,
      pitch: targetPitch,
      duration: 850
    });
  }

  function loadCircuit(sessionInfo, options = {}) {
    currentSessionInfo = sessionInfo;
    currentCircuitConfig = options.circuitConfig || global.resolveCircuitConfig?.(sessionInfo) || null;
    currentCircuitKey = String(sessionInfo?.circuit_key ?? sessionInfo?.circuitKey ?? currentCircuitConfig?.id ?? "default");
    currentBacingerCoords = Array.isArray(options.bacingerCoords) ? options.bacingerCoords : null;
    currentTelemetry = null;
    currentRawBounds = null;
    fineTuning = loadFineTuning(currentCircuitKey);

    if (!map) {
      init({
        center: currentCircuitConfig?.center,
        zoom: currentCircuitConfig?.zoom,
        bearing: currentCircuitConfig?.bearing ?? -25
      });
    } else if (currentCircuitConfig) {
      flyToCircuit(currentCircuitConfig);
    }

    if (currentBacingerCoords?.length >= 15) {
      currentTelemetry = {
        trackTelemetry: { locations: [], carData: [] },
        laps: [],
        drivers: []
      };
      renderMapGeometry();
    } else if (mapReady) {
      map?.getSource("track-segments")?.setData({ type: "FeatureCollection", features: [] });
      map?.getSource("drs-zones")?.setData({ type: "FeatureCollection", features: [] });
      clearOverlayMarkers();
    }

    onStateChangeCallback?.({
      circuitConfig: currentCircuitConfig,
      circuitKey: currentCircuitKey,
      fineTuning: { ...fineTuning },
      colorMode,
      is3DView
    });
  }

  function setTrackTelemetry({ sessionInfo, trackTelemetry, laps, drivers, bacingerCoords }) {
    if (sessionInfo) currentSessionInfo = sessionInfo;
    if (bacingerCoords !== undefined) currentBacingerCoords = bacingerCoords;
    currentCircuitConfig = global.resolveCircuitConfig?.(currentSessionInfo) || currentCircuitConfig;
    currentCircuitKey = String(currentSessionInfo?.circuit_key ?? currentSessionInfo?.circuitKey ?? currentCircuitConfig?.id ?? "default");
    fineTuning = loadFineTuning(currentCircuitKey);

    calibrateAlignment(trackTelemetry?.locations || [], currentCircuitConfig, currentBacingerCoords);
    currentTelemetry = {
      trackTelemetry: trackTelemetry || { locations: [], carData: [] },
      laps: laps || [],
      drivers: drivers || []
    };
    renderMapGeometry();
  }

  function projectRawPoint(x, y) {
    const fn = buildProjectionFn();
    return fn ? fn(x, y) : null;
  }

  function updateDrivers(selectedDrivers, positionsMap, focusedNumber) {
    if (!map) return;
    const activeSet = new Set();

    (selectedDrivers || []).forEach(piloto => {
      const numero = String(piloto.number);
      const pos = positionsMap instanceof Map ? positionsMap.get(numero) : positionsMap?.[numero];
      if (!pos || !Number.isFinite(pos.lon) || !Number.isFinite(pos.lat)) return;
      activeSet.add(numero);

      let entry = driverMarkers.get(numero);
      if (!entry) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "maplibre-driver-marker";
        el.innerHTML = `
          <span class="driver-badge-card">
            <span class="driver-badge-top">
              <strong class="driver-badge-pos"></strong>
              <span class="driver-badge-code"></span>
            </span>
            <span class="driver-badge-speed"></span>
          </span>
          <span class="driver-badge-line"></span>
          <span class="driver-car-dot"></span>
        `;
        el.addEventListener("click", evt => {
          evt.stopPropagation();
          onDriverFocusCallback?.(numero);
        });
        const marker = new global.maplibregl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([pos.lon, pos.lat])
          .addTo(map);
        entry = {
          marker,
          el,
          posEl: el.querySelector(".driver-badge-pos"),
          codeEl: el.querySelector(".driver-badge-code"),
          speedEl: el.querySelector(".driver-badge-speed"),
          lastPos: "",
          lastCode: "",
          lastSpeed: "",
          lastColor: ""
        };
        driverMarkers.set(numero, entry);
      }

      entry.marker.setLngLat([pos.lon, pos.lat]);

      const color = safeColor(piloto.teamColor);
      if (entry.lastColor !== color) {
        entry.el.style.setProperty("--driver-color", color);
        entry.lastColor = color;
      }

      const posLabel = piloto.position ? `#${piloto.position}` : `#${numero}`;
      if (entry.lastPos !== posLabel) {
        entry.posEl.textContent = posLabel;
        entry.lastPos = posLabel;
      }

      const codeLabel = piloto.code || numero;
      if (entry.lastCode !== codeLabel) {
        entry.codeEl.textContent = codeLabel;
        entry.lastCode = codeLabel;
      }

      const speedText = Number.isFinite(pos.speed) && pos.speed >= 0
        ? `→ ${Math.round(pos.speed)} km/h`
        : "→ -- km/h";
      if (entry.lastSpeed !== speedText) {
        entry.speedEl.textContent = speedText;
        entry.lastSpeed = speedText;
      }

      entry.el.classList.toggle("is-focused", numero === String(focusedNumber || ""));
    });

    for (const [numero, entry] of driverMarkers.entries()) {
      if (!activeSet.has(numero)) {
        entry.marker.remove();
        driverMarkers.delete(numero);
      }
    }
  }

  function updateSafetyCar(coord) {
    if (!map) return;
    if (!coord || !Number.isFinite(coord[0]) || !Number.isFinite(coord[1])) {
      if (safetyCarMarker) {
        safetyCarMarker.remove();
        safetyCarMarker = null;
      }
      return;
    }
    if (!safetyCarMarker) {
      const el = document.createElement("div");
      el.className = "maplibre-sc-marker";
      el.textContent = "SC";
      el.title = "Safety Car";
      safetyCarMarker = new global.maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat(coord)
        .addTo(map);
    } else {
      safetyCarMarker.setLngLat(coord);
    }
  }

  function updateTrackStatus({ raceControlState, sectorFlagStates }) {
    currentTrackStatus = {
      raceControlState: raceControlState || "green",
      sectorFlagStates: sectorFlagStates || {}
    };
    const hasYellowOrRed = currentTrackStatus.raceControlState === "red"
      || Object.values(currentTrackStatus.sectorFlagStates).includes("yellow");

    if (hasYellowOrRed && !flagPulseTimer) {
      flagPulseTimer = setInterval(() => {
        flagPulsePhase = !flagPulsePhase;
        if (currentTelemetry) {
          const built = buildTelemetryFeatures(
            currentTelemetry.trackTelemetry,
            currentTelemetry.laps,
            currentTelemetry.drivers
          );
          if (built) map?.getSource("track-segments")?.setData(built.segmentGeojson);
        }
      }, 650);
    } else if (!hasYellowOrRed && flagPulseTimer) {
      clearInterval(flagPulseTimer);
      flagPulseTimer = null;
      flagPulsePhase = false;
    }

    if (currentTelemetry && mapReady) {
      const built = buildTelemetryFeatures(
        currentTelemetry.trackTelemetry,
        currentTelemetry.laps,
        currentTelemetry.drivers
      );
      if (built) map?.getSource("track-segments")?.setData(built.segmentGeojson);
    }
  }

  function zoomIn() {
    map?.zoomIn({ duration: 280 });
  }

  function zoomOut() {
    map?.zoomOut({ duration: 280 });
  }

  function resetCamera() {
    if (!map) return;
    const cfg = currentCircuitConfig;
    map.easeTo({
      center: cfg?.center || map.getCenter(),
      zoom: cfg?.zoom || 14.5,
      bearing: cfg?.bearing ?? -25,
      pitch: is3DView ? 52 : 0,
      duration: 600
    });
  }

  function toggle3DView() {
    is3DView = !is3DView;
    map?.easeTo({
      pitch: is3DView ? 52 : 0,
      duration: 600
    });
    return is3DView;
  }

  function toggleColorMode() {
    colorMode = colorMode === "speed" ? "sectors" : "speed";
    if (currentTelemetry && mapReady) {
      const built = buildTelemetryFeatures(
        currentTelemetry.trackTelemetry,
        currentTelemetry.laps,
        currentTelemetry.drivers
      );
      if (built) map?.getSource("track-segments")?.setData(built.segmentGeojson);
    }
    return colorMode;
  }

  function setShowTelemetryCards(visible) {
    showTelemetryCards = Boolean(visible);
    try {
      localStorage.setItem(CARDS_STORAGE_KEY, String(showTelemetryCards));
    } catch {
      // ignore storage quota errors
    }
    if (map) {
      telemetryCardMarkers.forEach(marker => {
        if (showTelemetryCards) marker.addTo(map);
        else marker.remove();
      });
    }
    return showTelemetryCards;
  }

  function toggleTelemetryCards() {
    return setShowTelemetryCards(!showTelemetryCards);
  }

  function setFineTuning(partial) {
    fineTuning = {
      ...fineTuning,
      ...partial
    };
    saveFineTuning(currentCircuitKey, fineTuning);
    renderMapGeometry();
    return { ...fineTuning };
  }

  function resetFineTuning() {
    fineTuning = { offsetLat: 0, offsetLon: 0, rotation: 0, scale: 1 };
    saveFineTuning(currentCircuitKey, fineTuning);
    renderMapGeometry();
    return { ...fineTuning };
  }

  function getState() {
    return {
      colorMode,
      is3DView,
      showTelemetryCards,
      circuitKey: currentCircuitKey,
      circuitConfig: currentCircuitConfig,
      fineTuning: { ...fineTuning }
    };
  }

  global.PistaCircuitMap = {
    init,
    loadCircuit,
    setTrackTelemetry,
    projectRawPoint,
    updateDrivers,
    updateSafetyCar,
    updateTrackStatus,
    zoomIn,
    zoomOut,
    resetCamera,
    toggle3DView,
    toggleColorMode,
    toggleTelemetryCards,
    setShowTelemetryCards,
    setFineTuning,
    resetFineTuning,
    getState
  };
})(window);
