(function (global) {
  "use strict";

  const DB_NAME = "pista-aberta-openf1";
  const DB_VERSION = 1;
  const OPENF1_API_BASE = "https://api.openf1.org/v1";
  const WORKER_OPENF1_BASE = "https://f1-live.thenamelesspresence.workers.dev/v1";
  const MIN_REQUEST_INTERVAL_MS = 280;
  const MAX_RETRIES = 4;

  let dbPromise = null;
  let requestQueue = Promise.resolve();
  let lastRequestAt = 0;
  let activeFetches = 0;
  let statusListener = null;
  let lastStatusState = "ready";

  function notifyStatus(state, detail) {
    lastStatusState = state;
    if (typeof statusListener === "function") {
      try {
        statusListener({ state, detail: detail || "", activeFetches });
      } catch (err) {
        console.warn("OpenF1Cache status listener error:", err);
      }
    }
  }

  function beginFetch(detail) {
    activeFetches += 1;
    notifyStatus("fetching", detail || "FETCHING API...");
  }

  function endFetch(finalState) {
    activeFetches = Math.max(0, activeFetches - 1);
    if (activeFetches === 0) {
      notifyStatus(finalState || lastStatusState || "ready");
    }
  }

  function isSessionFinished(session) {
    if (!session) return false;
    const rawEnd = session.date_end || session.dateEnd;
    if (!rawEnd) return false;
    const endDate = new Date(rawEnd);
    return Number.isFinite(endDate.getTime()) && endDate < new Date();
  }

  function openDatabase() {
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === "undefined") {
      return Promise.reject(new Error("IndexedDB indisponível neste navegador."));
    }
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = event => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains("sessions")) {
          db.createObjectStore("sessions", { keyPath: "year" });
        }
        if (!db.objectStoreNames.contains("sessionBundles")) {
          db.createObjectStore("sessionBundles", { keyPath: "session_key" });
        }
        if (!db.objectStoreNames.contains("windows")) {
          const windowsStore = db.createObjectStore("windows", { keyPath: "key" });
          windowsStore.createIndex("by_session", "session_key", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error("Erro ao abrir IndexedDB."));
      };
    });
    return dbPromise;
  }

  async function idbGet(storeName, key) {
    try {
      const db = await openDatabase();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn(`IndexedDB read (${storeName}) falhou:`, err);
      return null;
    }
  }

  async function idbPut(storeName, value) {
    try {
      const db = await openDatabase();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        const req = store.put(value);
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn(`IndexedDB write (${storeName}) falhou:`, err);
      return false;
    }
  }

  async function idbGetWindowsBySession(sessionKey) {
    try {
      const db = await openDatabase();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("windows", "readonly");
        const store = tx.objectStore("windows");
        const index = store.index("by_session");
        const req = index.getAll(String(sessionKey));
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn("IndexedDB windows read falhou:", err);
      return [];
    }
  }

  async function idbClearAll() {
    try {
      const db = await openDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["sessions", "sessionBundles", "windows"], "readwrite");
        tx.objectStore("sessions").clear();
        tx.objectStore("sessionBundles").clear();
        tx.objectStore("windows").clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      notifyStatus("ready", "Cache limpa");
      return true;
    } catch (err) {
      console.warn("IndexedDB clear falhou:", err);
      return false;
    }
  }

  function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      function onAbort() {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      }
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  function enqueuePaced(task) {
    const run = requestQueue.then(async () => {
      const now = Date.now();
      const wait = Math.max(0, lastRequestAt + MIN_REQUEST_INTERVAL_MS - now);
      if (wait > 0) await sleep(wait);
      lastRequestAt = Date.now();
      return task();
    }, async () => {
      lastRequestAt = Date.now();
      return task();
    });
    requestQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  async function fetchJsonWithBackoff(url, options = {}) {
    const signal = options.signal;
    const allow404Empty = options.allow404Empty !== false;
    let lastError = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      try {
        const resp = await enqueuePaced(() => fetch(url, signal ? { signal } : undefined));
        if (resp.status === 404 && allow404Empty) {
          return [];
        }
        if (resp.status === 429 || (resp.status >= 500 && resp.status < 600)) {
          const retryAfter = Number(resp.headers.get("Retry-After"));
          const backoffMs = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 12000)
            : Math.min(700 * Math.pow(2, attempt) + Math.floor(Math.random() * 250), 10000);
          lastError = new Error(`OpenF1 HTTP ${resp.status}`);
          if (attempt < MAX_RETRIES) {
            await sleep(backoffMs, signal);
            continue;
          }
          throw lastError;
        }
        if (!resp.ok) {
          const err = new Error(`OpenF1 respondeu com HTTP ${resp.status}`);
          err.status = resp.status;
          throw err;
        }
        const data = await resp.json();
        return Array.isArray(data) ? data : [];
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        lastError = err;
        if (err?.status === 422 || err?.status === 400 || err?.status === 401 || err?.status === 403) {
          throw err;
        }
        if (attempt < MAX_RETRIES) {
          const backoffMs = 650 * Math.pow(2, attempt) + Math.floor(Math.random() * 200);
          await sleep(backoffMs, signal);
          continue;
        }
      }
    }
    throw lastError || new Error("Falha ao contactar OpenF1.");
  }

  async function fetchOpenF1Endpoint(path, options = {}) {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const directUrl = `${OPENF1_API_BASE}${cleanPath}`;
    try {
      return await fetchJsonWithBackoff(directUrl, options);
    } catch (directErr) {
      if (directErr?.name === "AbortError" || directErr?.status === 422) throw directErr;
      const endpointName = cleanPath.slice(1).split("?")[0];
      if (endpointName !== "car_data") {
        try {
          return await fetchJsonWithBackoff(`${WORKER_OPENF1_BASE}${cleanPath}`, options);
        } catch {
          throw directErr;
        }
      }
      throw directErr;
    }
  }

  function compactLocationRecords(records) {
    if (!Array.isArray(records)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < records.length; i += 1) {
      const r = records[i];
      if (!r) continue;
      const d = Number(r.driver_number ?? r.d);
      const t = typeof r.t === "number" ? r.t : Date.parse(r.date || "");
      const x = Number(r.x);
      const y = Number(r.y);
      if (!Number.isFinite(d) || !Number.isFinite(t) || !Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (x === 0 && y === 0) continue;
      const key = `${d}|${t}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ d, t, x, y });
    }
    return out;
  }

  function compactCarDataRecords(records) {
    if (!Array.isArray(records)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < records.length; i += 1) {
      const r = records[i];
      if (!r) continue;
      const d = Number(r.driver_number ?? r.d);
      const t = typeof r.t === "number" ? r.t : Date.parse(r.date || "");
      const s = Number(r.speed ?? r.s);
      const drs = Number(r.drs ?? 0);
      if (!Number.isFinite(d) || !Number.isFinite(t) || !Number.isFinite(s)) continue;
      const key = `${d}|${t}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ d, t, s, drs: Number.isFinite(drs) ? drs : 0 });
    }
    return out;
  }

  function compactDriverRecords(records) {
    if (!Array.isArray(records)) return [];
    return records.map(d => ({
      driver_number: d.driver_number,
      name_acronym: d.name_acronym || "",
      full_name: d.full_name || "",
      broadcast_name: d.broadcast_name || "",
      team_name: d.team_name || "",
      team_colour: d.team_colour || "",
      headshot_url: d.headshot_url || ""
    }));
  }

  function compactLapRecords(records) {
    if (!Array.isArray(records)) return [];
    return records.map(l => ({
      driver_number: l.driver_number,
      lap_number: l.lap_number,
      date_start: l.date_start,
      lap_duration: l.lap_duration,
      duration_sector_1: l.duration_sector_1,
      duration_sector_2: l.duration_sector_2,
      duration_sector_3: l.duration_sector_3,
      is_pit_out_lap: Boolean(l.is_pit_out_lap),
      st_speed: l.st_speed ?? null
    }));
  }

  function pickReferenceLaps(laps, limit = 5) {
    if (!Array.isArray(laps) || !laps.length) return [];
    const clean = laps.filter(l =>
      l && l.date_start && Number(l.lap_duration) > 40 && !l.is_pit_out_lap
      && Number.isFinite(Date.parse(l.date_start))
    );
    const withSectors = clean.filter(l =>
      Number(l.duration_sector_1) > 0 && Number(l.duration_sector_2) > 0 && Number(l.duration_sector_3) > 0
    );
    const pool = (withSectors.length ? withSectors : clean)
      .slice()
      .sort((a, b) => Number(a.lap_duration) - Number(b.lap_duration));

    // Prioriza pilotos diferentes caso os dados de localização de um piloto falhem
    const picked = [];
    const seenDrivers = new Set();
    for (const lap of pool) {
      const drv = String(lap.driver_number);
      if (!seenDrivers.has(drv)) {
        seenDrivers.add(drv);
        picked.push(lap);
        if (picked.length >= limit) break;
      }
    }
    for (const lap of pool) {
      if (picked.length >= limit) break;
      if (!picked.includes(lap)) picked.push(lap);
    }
    return picked;
  }

  function pickReferenceLap(laps) {
    return pickReferenceLaps(laps, 1)[0] || null;
  }

  async function getRacesByYear(year) {
    const y = Number(year);
    const now = Date.now();
    const cached = await idbGet("sessions", y);
    const currentYear = new Date().getFullYear();
    const cacheMaxAge = y < currentYear ? 7 * 86400 * 1000 : 15 * 60 * 1000;
    if (cached && Array.isArray(cached.races) && (now - (cached.updatedAt || 0) < cacheMaxAge)) {
      const hasMissingCircuitKey = cached.races.some(r => r.circuit_key == null);
      if (!hasMissingCircuitKey) {
        return cached.races;
      }
    }

    beginFetch("A carregar corridas OpenF1...");
    try {
      const raw = await fetchOpenF1Endpoint(`/sessions?year=${encodeURIComponent(y)}&session_name=Race`);
      const races = raw
        .filter(s => {
          if (!s || s.session_key == null || s.is_cancelled === true) return false;
          const endMs = Date.parse(s.date_end || "");
          return Number.isFinite(endMs) && endMs < Date.now();
        })
        .map(s => ({
          session_key: s.session_key,
          year: Number(s.year || String(s.date_start || "").slice(0, 4) || y),
          name: s.meeting_name || s.session_name || "Grande Prémio",
          meeting_name: s.meeting_name || "",
          circuit_key: s.circuit_key ?? null,
          circuit_short_name: s.circuit_short_name || "",
          country_name: s.country_name || "",
          location: s.location || "",
          date_start: s.date_start || "",
          date_end: s.date_end || ""
        }))
        .sort((a, b) => Date.parse(a.date_start || a.date_end) - Date.parse(b.date_start || b.date_end));

      await idbPut("sessions", { year: y, races, updatedAt: Date.now() });
      endFetch(lastStatusState);
      return races;
    } catch (err) {
      endFetch("error");
      if (cached && Array.isArray(cached.races)) return cached.races;
      throw err;
    }
  }

  async function getSessionBundle(sessionKey, sessionHint = null, options = {}) {
    const key = String(sessionKey);
    const finished = isSessionFinished(sessionHint);

    // Regra de Invalidação Inteligente: se a sessão terminou, verifica primeiro IndexedDB
    if (finished || !sessionHint) {
      const cached = await idbGet("sessionBundles", key);
      if (cached && (isSessionFinished(cached.sessionInfo) || finished)) {
        const hasCore = Array.isArray(cached.drivers) && cached.drivers.length
          && Array.isArray(cached.laps)
          && cached.trackTelemetry
          && Array.isArray(cached.trackTelemetry.locations)
          && cached.trackTelemetry.locations.length >= 15;
        if (hasCore && (!options.requireReplayExtras || cached.replayExtras)) {
          notifyStatus("cached", "TRACK DATA · CACHED");
          return { bundle: cached, fromCache: true };
        }
      }
    }

    beginFetch("FETCHING API...");
    try {
      let sessionInfo = sessionHint;
      if (!sessionInfo || !sessionInfo.date_end || sessionInfo.circuit_key == null) {
        try {
          const sessions = await fetchOpenF1Endpoint(`/sessions?session_key=${encodeURIComponent(key)}`);
          if (sessions?.[0]) {
            sessionInfo = {
              ...(sessionInfo || {}),
              ...sessions[0],
              sessionKey: String(sessions[0].session_key),
              name: sessions[0].meeting_name || sessions[0].session_name || sessionInfo?.name || "Grande Prémio",
              dateStart: sessions[0].date_start,
              dateEnd: sessions[0].date_end,
              circuitShortName: sessions[0].circuit_short_name || "",
              countryName: sessions[0].country_name || "",
              location: sessions[0].location || ""
            };
          }
        } catch (err) {
          console.warn("Não foi possível obter metadados /sessions da OpenF1:", err);
        }
      }

      const existing = await idbGet("sessionBundles", key);
      let drivers = existing?.drivers?.length ? existing.drivers : null;
      let laps = existing?.laps?.length ? existing.laps : null;

      if (!drivers) {
        const rawDrivers = await fetchOpenF1Endpoint(`/drivers?session_key=${encodeURIComponent(key)}`);
        drivers = compactDriverRecords(rawDrivers);
      }
      if (!laps) {
        const rawLaps = await fetchOpenF1Endpoint(`/laps?session_key=${encodeURIComponent(key)}`);
        laps = compactLapRecords(rawLaps);
      }

      let trackTelemetry = existing?.trackTelemetry || null;
      if (!trackTelemetry || !Array.isArray(trackTelemetry.locations) || trackTelemetry.locations.length < 15) {
        const candidateLaps = pickReferenceLaps(laps, 5);
        let chosenLap = null;
        let lapStartMs = null;
        let lapEndMs = null;
        let lapDriverNumber = null;
        let refLocations = [];
        let refCarData = [];

        for (const lap of candidateLaps) {
          const drv = Number(lap.driver_number);
          const startMs = Date.parse(lap.date_start);
          const endMs = startMs + Number(lap.lap_duration) * 1000;
          const dIni = encodeURIComponent(new Date(startMs).toISOString());
          const dFim = encodeURIComponent(new Date(endMs).toISOString());
          const locQuery = `/location?session_key=${encodeURIComponent(key)}&driver_number=${encodeURIComponent(drv)}&date>=${dIni}&date<=${dFim}`;
          try {
            const locs = compactLocationRecords(await fetchOpenF1Endpoint(locQuery));
            if (locs.length >= 15) {
              chosenLap = lap;
              lapDriverNumber = drv;
              lapStartMs = startMs;
              lapEndMs = endMs;
              refLocations = locs;
              const carQuery = `/car_data?session_key=${encodeURIComponent(key)}&driver_number=${encodeURIComponent(drv)}&date>=${dIni}&date<=${dFim}`;
              try {
                refCarData = compactCarDataRecords(await fetchOpenF1Endpoint(carQuery));
              } catch (carErr) {
                console.warn("Falha ao obter volta de referência /car_data:", carErr);
              }
              break;
            }
          } catch (err) {
            console.warn(`Falha ao obter volta de referência /location (piloto ${drv}):`, err);
          }
        }

        if (refLocations.length < 15 && sessionInfo?.date_start) {
          const sessionStart = Date.parse(sessionInfo.date_start);
          if (Number.isFinite(sessionStart)) {
            for (const drvObj of (drivers || []).slice(0, 4)) {
              const drv = Number(drvObj.driver_number);
              const startMs = sessionStart + 120 * 1000;
              const endMs = startMs + 150 * 1000;
              const dIni = encodeURIComponent(new Date(startMs).toISOString());
              const dFim = encodeURIComponent(new Date(endMs).toISOString());
              const locQuery = `/location?session_key=${encodeURIComponent(key)}&driver_number=${encodeURIComponent(drv)}&date>=${dIni}&date<=${dFim}`;
              try {
                const locs = compactLocationRecords(await fetchOpenF1Endpoint(locQuery));
                if (locs.length >= 15) {
                  lapDriverNumber = drv;
                  lapStartMs = startMs;
                  lapEndMs = endMs;
                  refLocations = locs;
                  const carQuery = `/car_data?session_key=${encodeURIComponent(key)}&driver_number=${encodeURIComponent(drv)}&date>=${dIni}&date<=${dFim}`;
                  try {
                    refCarData = compactCarDataRecords(await fetchOpenF1Endpoint(carQuery));
                  } catch {
                    // ignora falha pontual de car_data
                  }
                  break;
                }
              } catch {
                // tenta próximo piloto
              }
            }
          }
        }

        trackTelemetry = {
          lapDriverNumber,
          lapNumber: chosenLap?.lap_number ?? null,
          lapStartMs,
          lapEndMs,
          lapDuration: chosenLap?.lap_duration ?? null,
          lapSectors: chosenLap
            ? [
                Number(chosenLap.duration_sector_1) || null,
                Number(chosenLap.duration_sector_2) || null,
                Number(chosenLap.duration_sector_3) || null
              ]
            : null,
          locations: refLocations,
          carData: refCarData
        };
      }

      const bundle = {
        session_key: key,
        date_end: sessionInfo?.date_end || sessionInfo?.dateEnd || "",
        cachedAt: Date.now(),
        sessionInfo: sessionInfo || existing?.sessionInfo || { session_key: key },
        drivers: drivers || [],
        laps: laps || [],
        trackTelemetry,
        replayExtras: options.replayExtras || existing?.replayExtras || null
      };

      const hasValidTrack = Array.isArray(trackTelemetry?.locations) && trackTelemetry.locations.length >= 15;
      if (isSessionFinished(bundle.sessionInfo)) {
        await idbPut("sessionBundles", bundle);
        endFetch(hasValidTrack ? "cached" : "ready");
      } else {
        endFetch("ready");
      }
      return { bundle, fromCache: false };
    } catch (err) {
      endFetch("error");
      throw err;
    }
  }

  async function saveSessionReplayExtras(sessionKey, sessionInfo, replayExtras) {
    const key = String(sessionKey);
    if (!isSessionFinished(sessionInfo)) return false;
    const existing = (await idbGet("sessionBundles", key)) || { session_key: key };
    return idbPut("sessionBundles", {
      ...existing,
      session_key: key,
      date_end: sessionInfo?.date_end || sessionInfo?.dateEnd || existing.date_end || "",
      cachedAt: Date.now(),
      sessionInfo: sessionInfo || existing.sessionInfo,
      replayExtras
    });
  }

  async function fetchChunkedWindow(endpoint, sessionKey, inicioMs, fimMs, signal) {
    const tryRange = async (start, end) => {
      const q = `session_key=${encodeURIComponent(sessionKey)}&date>=${encodeURIComponent(new Date(start).toISOString())}&date<=${encodeURIComponent(new Date(end).toISOString())}`;
      return fetchOpenF1Endpoint(`/${endpoint}?${q}`, { signal });
    };

    try {
      return await tryRange(inicioMs, fimMs);
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      if (err?.status === 422 && fimMs - inicioMs > 30000) {
        const subStep = Math.max(30000, Math.floor((fimMs - inicioMs) / 4));
        const combined = [];
        for (let t = inicioMs; t < fimMs; t += subStep) {
          const subEnd = Math.min(fimMs, t + subStep);
          const chunk = await tryRange(t, subEnd);
          if (Array.isArray(chunk)) combined.push(...chunk);
        }
        return combined;
      }
      throw err;
    }
  }

  async function getWindowTelemetry(sessionKey, windowIndex, inicioMs, fimMs, sessionInfo, options = {}) {
    const key = `${sessionKey}:${windowIndex}`;
    const finished = isSessionFinished(sessionInfo);

    if (finished) {
      const cached = await idbGet("windows", key);
      if (cached && cached.inicio <= inicioMs + 1000 && cached.fim >= fimMs - 1000
        && Array.isArray(cached.location) && Array.isArray(cached.car_data)) {
        notifyStatus("cached", "TRACK DATA · CACHED");
        return { ...cached, fromCache: true };
      }
    }

    beginFetch("FETCHING API...");
    try {
      const signal = options.signal;
      const rawLoc = await fetchChunkedWindow("location", sessionKey, inicioMs, fimMs, signal);
      let rawCar = [];
      try {
        rawCar = await fetchChunkedWindow("car_data", sessionKey, inicioMs, fimMs, signal);
      } catch (carErr) {
        if (carErr?.name === "AbortError") throw carErr;
        console.warn(`OpenF1 /car_data janela ${windowIndex} indisponível:`, carErr);
      }

      const record = {
        key,
        session_key: String(sessionKey),
        windowIndex,
        inicio: inicioMs,
        fim: fimMs,
        location: compactLocationRecords(rawLoc),
        car_data: compactCarDataRecords(rawCar),
        cachedAt: Date.now()
      };

      if (finished) {
        await idbPut("windows", record);
        endFetch("cached");
      } else {
        endFetch("ready");
      }
      return { ...record, fromCache: false };
    } catch (err) {
      if (err?.name === "AbortError") {
        endFetch(finished ? "cached" : "ready");
      } else {
        endFetch("error");
      }
      throw err;
    }
  }

  async function loadCachedWindowsForSession(sessionKey) {
    return idbGetWindowsBySession(sessionKey);
  }

  async function fetchReplayFallbackFromOpenF1(sessionKey) {
    const key = encodeURIComponent(sessionKey);
    beginFetch("FETCHING API...");
    try {
      const [drivers, positions, stints, laps, messages, weather, radio] = await Promise.all([
        fetchOpenF1Endpoint(`/drivers?session_key=${key}`).catch(() => []),
        fetchOpenF1Endpoint(`/position?session_key=${key}`).catch(() => []),
        fetchOpenF1Endpoint(`/stints?session_key=${key}`).catch(() => []),
        fetchOpenF1Endpoint(`/laps?session_key=${key}`).catch(() => []),
        fetchOpenF1Endpoint(`/race_control?session_key=${key}`).catch(() => []),
        fetchOpenF1Endpoint(`/weather?session_key=${key}`).catch(() => []),
        fetchOpenF1Endpoint(`/team_radio?session_key=${key}`).catch(() => [])
      ]);
      endFetch("ready");
      return { drivers, positions, stints, laps, messages, weather, radio, unavailableFeeds: [] };
    } catch (err) {
      endFetch("error");
      throw err;
    }
  }

  global.OpenF1Cache = {
    OPENF1_API_BASE,
    isSessionFinished,
    setStatusListener(fn) {
      statusListener = fn;
    },
    getRacesByYear,
    getSessionBundle,
    saveSessionReplayExtras,
    getWindowTelemetry,
    loadCachedWindowsForSession,
    fetchReplayFallbackFromOpenF1,
    fetchOpenF1Endpoint,
    compactLocationRecords,
    compactCarDataRecords,
    pickReferenceLap,
    clearCache: idbClearAll
  };
})(window);
