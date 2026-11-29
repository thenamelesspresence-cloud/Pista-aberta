const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store"
};

const LIVE_TIMING_ORIGIN = "https://livetiming.formula1.com";
const OPENF1_API_ORIGIN = "https://api.openf1.org/v1";
const OPENF1_HISTORICAL_CACHE_TTL = 3600;
const OPENF1_RETRY_DELAY_MS = 600;
const OPENF1_MAX_RETRIES = 2;
const OPENF1_LOCATION_CACHE_TTL = 86400;
const OPENF1_LOCATION_RETRY_DELAY_MS = 1000;
let openF1LocationQueue = Promise.resolve();
const OPENF1_PROXY_ENDPOINTS = new Set([
  "sessions",
  "weather",
  "position",
  "location",
  "stints",
  "drivers",
  "laps",
  "race_control",
  "team_radio"
]);
const FEED_FILES = {
  timingData: { name: "TimingData", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  timingAppData: { name: "TimingAppData", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  trackStatus: { name: "TrackStatus", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  drivers: { name: "DriverList", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  messages: { name: "RaceControlMessages", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  weather: { name: "WeatherData", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  position: { name: "Position", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  radio: { name: "TeamRadio", extensions: [".z.jsonStream", ".jsonStream", ".json"] }
};

function respond(body, status = 200, headers = {}) {
  return new Response(body, {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      ...headers
    }
  });
}

function mergeObjects(previous, next) {
  if (!previous || typeof previous !== "object" || Array.isArray(previous)) return next;
  if (!next || typeof next !== "object" || Array.isArray(next)) return next;

  const merged = { ...previous };
  for (const [key, value] of Object.entries(next)) {
    merged[key] = value && typeof value === "object" && !Array.isArray(value)
      ? mergeObjects(merged[key], value)
      : value;
  }
  return merged;
}

function obterCapturasRadio(feed) {
  const radio = feed?.TeamRadio || feed?.teamRadio || feed;
  const capturas = radio?.Captures || radio?.captures;
  if (Array.isArray(capturas)) return capturas;
  if (capturas && typeof capturas === "object") return Object.values(capturas);
  return [];
}

function parseFeed(text, acumularHistoricoRadio = false) {
  const cleanText = text.replace(/^\uFEFF/, "").trim();
  if (!cleanText) return null;

  const capturasRadio = new Map();
  const guardarCapturasRadio = feed => {
    if (!acumularHistoricoRadio) return;
    obterCapturasRadio(feed).forEach(captura => {
      if (!captura || typeof captura !== "object") return;
      const chave = `${captura.Utc || captura.utc || ""}|${captura.RacingNumber || captura.racingNumber || ""}|${captura.Path || captura.path || ""}`;
      capturasRadio.set(chave, captura);
    });
  };

  let result = null;
  try {
    result = JSON.parse(cleanText);
    guardarCapturasRadio(result);
  } catch {
    for (const line of cleanText.split(/\r?\n/)) {
      const separator = line.indexOf("{");
      if (separator < 0) continue;
      try {
        const packet = JSON.parse(line.slice(separator));
        guardarCapturasRadio(packet);
        result = mergeObjects(result, packet);
      } catch {
        continue;
      }
    }
  }

  if (acumularHistoricoRadio && capturasRadio.size) {
    const radio = result?.TeamRadio || result?.teamRadio || {};
    result = {
      ...result,
      TeamRadio: { ...radio, Captures: [...capturasRadio.values()] }
    };
  }
  return result;
}

async function decompressFeed(encoded) {
  const base64 = encoded
    .replace(/^\uFEFF/, "")
    .replace(/\s+/g, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const binary = atob(base64);
  const compressed = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    compressed[index] = binary.charCodeAt(index);
  }

  const compressedStream = new Response(compressed).body;
  const decompressedStream = compressedStream.pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(decompressedStream).text();
}

async function fetchF1Json(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0",
      "Accept": "application/json"
    },
    cf: { cacheTtl: 0, cacheEverything: false }
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ao consultar ${url}`);
  }

  const raw = await response.text();
  const clean = raw.replace(/^\uFEFF/, "").trim();
  if (!clean) throw new Error(`Resposta vazia ao consultar ${url}`);
  try {
    return JSON.parse(clean);
  } catch (error) {
    throw new Error(`JSON inválido em ${url}: ${error.message}`);
  }
}

async function fetchFeed(baseUrl, fileName, extensions, acumularHistoricoRadio = false) {
  for (const extension of extensions) {
    try {
      const response = await fetch(`${baseUrl}${fileName}${extension}`, {
        headers: {
          "Accept": "application/json, text/plain, */*",
          "Origin": "https://www.formula1.com",
          "Referer": "https://www.formula1.com/",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36"
        },
        cf: { cacheTtl: 0, cacheEverything: false }
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) return {};
        continue;
      }
      const body = await response.text();
      const text = extension === ".z.jsonStream" ? await decompressFeed(body) : body;
      const data = parseFeed(text, acumularHistoricoRadio);
      if (data) return data;
    } catch {
      continue;
    }
  }
  return {};
}

async function fetchF1Feed(baseUrl, fileName, acumularHistoricoRadio = false) {
  const jsonUrl = new URL(`${fileName}.json`, baseUrl).href;
  try {
    return await fetchF1Json(jsonUrl);
  } catch (error) {
    console.warn(`Feed F1 ${fileName}.json indisponível: ${error.message}`);
  }

  const streamFeed = await fetchFeed(
    baseUrl,
    fileName,
    [".z.jsonStream", ".jsonStream"],
    acumularHistoricoRadio
  );
  return streamFeed && Object.keys(streamFeed).length ? streamFeed : {};
}

function openF1CacheTtl(url) {
  const parsedUrl = new URL(url);
  const endpoint = parsedUrl.pathname.split("/").pop();
  const sessionKey = parsedUrl.searchParams.get("session_key");
  const isHistoricalSessionList = endpoint === "sessions"
    && (parsedUrl.searchParams.has("year") || (sessionKey && sessionKey !== "latest"));
  const isHistoricalFeed = OPENF1_PROXY_ENDPOINTS.has(endpoint)
    && endpoint !== "sessions"
    && sessionKey
    && sessionKey !== "latest";
  return isHistoricalSessionList || isHistoricalFeed
    ? OPENF1_HISTORICAL_CACHE_TTL
    : 10;
}

async function fetchOpenF1Safe(url, options = {}) {
  const cacheTtl = options.cacheTtl == null ? openF1CacheTtl(url) : options.cacheTtl;
  const retryDelayMs = options.retryDelayMs == null ? OPENF1_RETRY_DELAY_MS : options.retryDelayMs;
  const maxRetries = options.maxRetries == null ? OPENF1_MAX_RETRIES : options.maxRetries;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const fetchOptions = {
      headers: { "Accept": "application/json" },
      cf: {
        cacheTtl,
        cacheEverything: true,
        cacheTtlByStatus: {
          "200-299": cacheTtl,
          "400-499": 0,
          "500-599": 0
        }
      }
    };
    if (options.signal) fetchOptions.signal = options.signal;
    const response = await fetch(url, fetchOptions);
    if (response.status !== 429 || attempt === maxRetries) return response;
    await new Promise(resolve => setTimeout(resolve, retryDelayMs));
  }
}

function enqueueOpenF1LocationFetch(task) {
  const queued = openF1LocationQueue.then(task, task);
  openF1LocationQueue = queued.then(() => undefined, () => undefined);
  return queued;
}

async function fetchOpenF1Array(path) {
  try {
    const response = await fetchOpenF1Safe(`${OPENF1_API_ORIGIN}${path}`);
    if (!response.ok) {
      console.warn(`OpenF1 ${path} respondeu com HTTP ${response.status}.`);
      return null;
    }
    const dados = await response.json();
    if (!Array.isArray(dados)) {
      console.warn(`OpenF1 ${path} devolveu uma resposta inválida.`);
      return null;
    }
    return dados;
  } catch (erro) {
    console.warn(`Não foi possível consultar OpenF1 ${path}.`, erro);
    return null;
  }
}

function raceSession(sessao, agora = Date.now()) {
  const dateEnd = Date.parse(sessao?.date_end || "");
  const year = Number(sessao?.year || String(sessao?.date_start || "").slice(0, 4));
  return sessao?.session_key != null
    && String(sessao.session_name || "").toLowerCase() === "race"
    && sessao.is_cancelled !== true
    && year >= 2026
    && Number.isFinite(dateEnd)
    && dateEnd < agora;
}

function raceListEntry(sessao) {
  return {
    session_key: sessao.session_key,
    year: Number(sessao.year || String(sessao.date_start || "").slice(0, 4)),
    name: sessao.meeting_name || "",
    meeting_name: sessao.meeting_name || "",
    circuit_short_name: sessao.circuit_short_name || "",
    country_name: sessao.country_name || "",
    location: sessao.location || "",
    date_start: sessao.date_start || "",
    date_end: sessao.date_end || ""
  };
}

async function obterCorridas(year) {
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(year) || year < 2026 || year > currentYear) {
    return { error: "Ano inválido.", status: 400 };
  }
  const sessoes = await fetchOpenF1Array(`/sessions?year=${year}&session_name=Race`);
  if (!Array.isArray(sessoes)) {
    return { error: "Não foi possível carregar as corridas OpenF1.", status: 502 };
  }
  return {
    races: sessoes
      .filter(sessao => raceSession(sessao))
      .map(raceListEntry)
      .sort((a, b) => Date.parse(a.date_start || a.date_end) - Date.parse(b.date_start || b.date_end))
  };
}

async function obterCorridaOpenF1(sessionKey) {
  if (sessionKey == null || sessionKey === "") {
    const races = await obterCorridas(2026);
    if (races.error) return races;
    sessionKey = String(races.races.at(-1)?.session_key || "");
    if (!sessionKey) return { error: "Ainda não existem corridas concluídas desde 2026.", status: 404 };
  }
  const chave = encodeURIComponent(sessionKey);
  let sessoes = await fetchOpenF1Array(`/sessions?session_key=${chave}`);
  if (!Array.isArray(sessoes)) {
    return { error: "Não foi possível localizar a sessão OpenF1.", status: 502 };
  }
  if (!sessoes.length) {
    return { error: "A corrida selecionada não foi encontrada na OpenF1.", status: 404 };
  }
  const sessao = sessoes?.find(item => raceSession(item));
  if (!sessao) {
    return { error: "A sessão pedida não é uma corrida concluída desde 2026.", status: 404 };
  }

  const filtro = `?session_key=${encodeURIComponent(sessao.session_key)}`;
  const endpoints = [
    ["drivers", "drivers"],
    ["positions", "position"],
    ["stints", "stints"],
    ["laps", "laps"],
    ["messages", "race_control"],
    ["weather", "weather"],
    ["radio", "team_radio"]
  ];
  const responses = [];
  const batchSize = 2;
  for (let inicio = 0; inicio < endpoints.length; inicio += batchSize) {
    if (inicio > 0) await new Promise(resolve => setTimeout(resolve, 250));
    const lote = endpoints.slice(inicio, inicio + batchSize);
    responses.push(...await Promise.all(
      lote.map(async ([key, endpoint]) => [key, await fetchOpenF1Array(`/${endpoint}${filtro}`)])
    ));
  }
  const data = Object.fromEntries(responses);
  const unavailableFeeds = endpoints
    .filter(([key]) => data[key] == null)
    .map(([, endpoint]) => endpoint);
  for (const [key] of endpoints) {
    if (data[key] == null) data[key] = [];
  }

  return {
    ok: true,
    source: "openf1-replay",
    active: false,
    sessionInfo: {
      ...raceListEntry(sessao),
      sessionKey: String(sessao.session_key),
      name: sessao.meeting_name || sessao.session_name || "Corrida",
      dateStart: sessao.date_start,
      dateEnd: sessao.date_end,
      circuitShortName: sessao.circuit_short_name || "",
      countryName: sessao.country_name || "",
      location: sessao.location || ""
    },
    openF1: { ...data, sessionKey: String(sessao.session_key), unavailableFeeds }
  };
}

async function proxyOpenF1(url, endpoint, signal) {
  const search = url.search
    .replace(/date%3E(?:%3D)?=/gi, "date>=")
    .replace(/date%3C(?:%3D)?=/gi, "date<=");
  const upstreamUrl = `${OPENF1_API_ORIGIN}/${endpoint}${search}`;
  try {
    const request = () => fetchOpenF1Safe(upstreamUrl, {
      cacheTtl: endpoint === "location" ? OPENF1_LOCATION_CACHE_TTL : undefined,
      retryDelayMs: endpoint === "location" ? OPENF1_LOCATION_RETRY_DELAY_MS : undefined,
      signal
    });
    const response = endpoint === "location"
      ? await enqueueOpenF1LocationFetch(request)
      : await request();
    const body = await response.text();
    const headers = new Headers(CORS_HEADERS);
    headers.set("Content-Type", response.headers.get("Content-Type") || "application/json; charset=utf-8");
    return new Response(body, { status: response.status, headers });
  } catch (error) {
    console.error(`Não foi possível encaminhar OpenF1 ${endpoint}.`, error);
    return respond(JSON.stringify({
      ok: false,
      error: `Não foi possível consultar OpenF1 (${endpoint}).`
    }), 502);
  }
}

async function fetchOpenF1Stints() {
  const sessoes = await fetchOpenF1Array("/sessions?session_key=latest");
  const sessionKey = sessoes?.[0]?.session_key;
  if (sessionKey == null) return null;

  const filtroSessao = `?session_key=${encodeURIComponent(sessionKey)}`;
  const [stints, laps] = await Promise.all([
    fetchOpenF1Array(`/stints${filtroSessao}`),
    fetchOpenF1Array(`/laps${filtroSessao}`)
  ]);
  return { sessionKey, stints, laps };
}

function normalizarPosicoes(feed) {
  const raiz = feed?.Position || feed?.position || feed || {};
  const entradas = raiz.Entries || raiz.entries || raiz.Lines || raiz.lines || raiz;
  if (!entradas || typeof entradas !== "object") return {};

  const posicoes = {};
  const lista = Array.isArray(entradas) ? entradas.entries() : Object.entries(entradas);
  for (const [chave, valor] of lista) {
    if (!valor || typeof valor !== "object") continue;
    const entrada = valor.Position && typeof valor.Position === "object" ? valor.Position : valor;
    const coordenada = campo => Number(entrada[campo] ?? entrada[campo.toLowerCase()] ?? NaN);
    const X = coordenada("X");
    const Y = coordenada("Y");
    const Z = coordenada("Z");
    if (![X, Y, Z].every(Number.isFinite)) continue;

    const numero = String(entrada.RacingNumber || entrada.racingNumber || entrada.Number || chave);
    const estadoPista = {};
    for (const campo of [
      "isOnTrack", "IsOnTrack", "hasLivePosition", "HasLivePosition",
      "inPit", "InPit", "isInPit", "IsInPit", "isPitLane", "IsPitLane",
      "inPitLane", "InPitLane", "pitLane", "PitLane", "pitStatus", "PitStatus"
    ]) {
      const valorEstado = entrada[campo] ?? valor[campo];
      if (valorEstado != null) estadoPista[campo] = valorEstado;
    }
    posicoes[numero] = { X, Y, Z, ...estadoPista };
  }
  return posicoes;
}

function normalizarMensagens(feed) {
  const mensagens = feed?.Messages || feed?.messages || feed;
  if (Array.isArray(mensagens)) return mensagens;
  return mensagens && typeof mensagens === "object" ? Object.values(mensagens) : [];
}

function normalizarEstadoTrackStatus(feed) {
  const estado = feed?.TrackStatus || feed?.trackStatus || feed || {};
  const code = String(estado.Status ?? estado.status ?? estado.Value ?? estado.value ?? "").trim();
  const message = String(estado.Message ?? estado.message ?? "").trim();
  const text = `${code} ${message}`.toUpperCase().replace(/[_-]+/g, " ");
  const rawSectorStatus = estado.SectorStatus || estado.sectorStatus || estado.Sectors || estado.sectors || {};
  const sectorEntries = Array.isArray(rawSectorStatus)
    ? rawSectorStatus.map((value, index) => [String(index + 1), value])
    : Object.entries(rawSectorStatus);
  for (const sector of ["1", "2", "3"]) {
    const value = estado[`Sector${sector}`] ?? estado[`sector${sector}`];
    if (value != null) sectorEntries.push([sector, value]);
  }
  const sectorFlags = {};
  for (const [sectorKey, sectorValue] of sectorEntries) {
    const sectorMatch = String(sectorKey).match(/(?:SECTOR|S)?\s*([123])$/i);
    if (!sectorMatch) continue;
    const rawValue = sectorValue && typeof sectorValue === "object"
      ? sectorValue.Status ?? sectorValue.status ?? sectorValue.Value ?? sectorValue.value ?? ""
      : sectorValue;
    const sectorText = String(rawValue).toUpperCase();
    if (sectorText === "1" || /GREEN|CLEAR/.test(sectorText)) sectorFlags[sectorMatch[1]] = "green";
    else if (sectorText === "2" || /YELLOW/.test(sectorText)) sectorFlags[sectorMatch[1]] = "yellow";
  }
  let state = null;
  if (/\bRED\b/.test(text) || code === "5") state = "red";
  else if (code === "6" || /VSC|VIRTUAL SAFETY CAR/.test(text) && !/ENDING|ENDED|CLEAR/.test(text)) state = "vsc";
  else if (code === "4" || /SAFETY ?CAR|SC DEPLOYED/.test(text) && !/ENDING|ENDED|CLEAR/.test(text)) state = "sc";
  else if (/YELLOW/.test(text) || code === "2") state = "yellow";
  else if (/GREEN|ALL CLEAR|TRACK CLEAR|VSC ENDING/.test(text) || ["1", "3", "7"].includes(code)) state = "green";
  return { code, message, state, sectorFlags };
}

function normalizarMeteorologia(feed) {
  const root = feed?.WeatherData || feed?.weatherData || feed?.weather || feed || {};
  const entries = root.Entries || root.entries;
  const weather = root.Current || root.current
    || (Array.isArray(entries) ? entries.at(-1) : entries && typeof entries === "object" ? Object.values(entries).at(-1) : null)
    || root;
  const valor = value => value && typeof value === "object" ? value.Value ?? value.value ?? null : value;
  const numero = value => {
    const raw = valor(value);
    if (raw == null || raw === "") return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  };
  return {
    air_temperature: numero(weather.AirTemp ?? weather.air_temperature ?? weather.airTemperature),
    track_temperature: numero(weather.TrackTemp ?? weather.track_temperature ?? weather.trackTemperature),
    humidity: numero(weather.Humidity ?? weather.humidity),
    rainfall: numero(weather.Rainfall ?? weather.rainfall),
    wind_speed: numero(weather.WindSpeed ?? weather.wind_speed ?? weather.windSpeed),
    wind_direction: numero(weather.WindDirection ?? weather.wind_direction ?? weather.windDirection)
  };
}

function normalizarStintsTimingApp(feed) {
  const linhas = feed?.Lines || feed?.lines || {};
  return Object.entries(linhas).flatMap(([numero, linha]) => {
    const stints = linha?.Stints || linha?.stints || [];
    const entradas = Array.isArray(stints)
      ? stints.map((stint, index) => [String(index), stint])
      : Object.entries(stints).sort(([a], [b]) => Number(a) - Number(b));
    return entradas.map(([index, stint]) => ({
      driver_number: String(numero),
      stint_number: Number(stint?.StintNumber ?? stint?.stint_number ?? Number(index) + 1),
      lap_start: Number(stint?.StartLaps ?? stint?.start_laps ?? stint?.lap_start ?? 0),
      tyre_age_at_start: Number(stint?.TyreAgeAtStart ?? stint?.tyre_age_at_start ?? 0),
      total_laps: Number(stint?.TotalLaps ?? stint?.total_laps),
      compound: stint?.Compound || stint?.compound || ""
    })).filter(stint => Number.isFinite(stint.stint_number));
  });
}

function normalizarRadio(feed, session) {
  const capturas = obterCapturasRadio(feed)
    .filter(entry => entry && typeof entry === "object")
    .map(entry => {
      const Utc = String(entry.Utc || entry.utc || "");
      const RacingNumber = String(entry.RacingNumber || entry.racingNumber || "");
      const Path = String(entry.Path || entry.path || "");
      if (!Path) return null;

      const recordingUrl = /^https?:\/\//i.test(Path)
        ? Path
        : Path.startsWith("/")
          ? `${LIVE_TIMING_ORIGIN}${Path}`
          : `${session}${Path}`;
      return { Utc, RacingNumber, Path, recordingUrl };
    })
    .filter(Boolean)
    .sort((a, b) => Date.parse(a.Utc || 0) - Date.parse(b.Utc || 0));
  return capturas.slice(-20);
}

function findSessionPath(homepage) {
  const cleanHtml = homepage.replace(/^\uFEFF/, "");
  const patterns = [
    /["']Path["']\s*:\s*["']([^"']+)["']/i,
    /\bPath\s*=\s*["']([^"']+)["']/i,
    /["']([^"']*\/static\/\d{4}\/[^"']+)["']/i
  ];

  for (const pattern of patterns) {
    const match = cleanHtml.match(pattern);
    if (!match) continue;
    const rawPath = match[1].replace(/\\\//g, "/").replace(/&amp;/g, "&");
    if (!rawPath || !/(?:^|\/)\d{4}\//.test(rawPath)) continue;

    try {
      const sessionUrl = new URL(rawPath, `${LIVE_TIMING_ORIGIN}/static/`);
      if (sessionUrl.hostname === "livetiming.formula1.com") {
        return sessionUrl.href.endsWith("/") ? sessionUrl.href : `${sessionUrl.href}/`;
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function obterSessionInfoF1() {
  const info = await fetchF1Json(`${LIVE_TIMING_ORIGIN}/static/SessionInfo.json`);
  if (!info?.Path) throw new Error("SessionInfo não contém o caminho da sessão.");
  return info;
}

function construirBaseUrlSessao(path) {
  const rawPath = String(path || "").trim().replace(/\\/g, "/");
  if (!rawPath) throw new Error("SessionInfo não contém o caminho da sessão.");

  let pathname = rawPath;
  if (/^https?:\/\//i.test(rawPath)) {
    const url = new URL(rawPath);
    if (url.hostname !== "livetiming.formula1.com") {
      throw new Error("SessionInfo devolveu um domínio de sessão inválido.");
    }
    pathname = url.pathname;
  }

  const cleanPath = pathname
    .replace(/^\/+|\/+$/g, "")
    .replace(/^static\//i, "");
  if (!cleanPath) throw new Error("SessionInfo devolveu um caminho de sessão inválido.");

  return new URL(`/static/${cleanPath}/`, LIVE_TIMING_ORIGIN).href;
}

async function loadSessionPath() {
  try {
    const response = await fetch("https://formula1.com", {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PistaAbertaLive/1.0)",
        "Accept": "text/html"
      },
      cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!response.ok) return null;
    const homepagePath = findSessionPath(await response.text());
    if (homepagePath) return homepagePath;

    const sessionInfoResponse = await fetch(`${LIVE_TIMING_ORIGIN}/static/SessionInfo.json`, {
      headers: { "User-Agent": "Pista Aberta Live Timing" },
      cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!sessionInfoResponse.ok) return null;
    const sessionInfo = parseFeed(await sessionInfoResponse.text());
    return findSessionPath(JSON.stringify(sessionInfo || {}));
  } catch {
    return null;
  }
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== "GET") {
      return respond(JSON.stringify({ ok: false, error: "Método não permitido." }), 405);
    }

    try {
      const url = new URL(request.url);
      if (url.pathname === "/f1-races") {
        const year = Number(url.searchParams.get("year"));
        const result = await obterCorridas(year);
        if (result.error) {
          return respond(JSON.stringify({ ok: false, error: result.error }), result.status);
        }
        return respond(JSON.stringify({ ok: true, races: result.races }), 200, {
          "Cache-Control": "public, max-age=3600"
        });
      }

      if (url.pathname === "/f1-live") {
        const race = await obterCorridaOpenF1(url.searchParams.get("session_key"));
        if (race.error) {
          return respond(JSON.stringify({ ok: false, error: race.error }), race.status);
        }
        return respond(JSON.stringify(race), 200, {
          "Cache-Control": "public, max-age=3600"
        });
      }

      if (url.pathname !== "/" && url.pathname !== "") {
        const match = url.pathname.match(/^\/v1\/([a-z_]+)\/?$/);
        const endpoint = match?.[1];
        if (!endpoint || !OPENF1_PROXY_ENDPOINTS.has(endpoint)) {
          return respond(JSON.stringify({ ok: false, error: "Endpoint não permitido." }), 404);
        }
        return await proxyOpenF1(url, endpoint, request.signal);
      }

      const session = await loadSessionPath();
      if (!session) {
        return respond(JSON.stringify({
          ok: true,
          session: null,
          drivers: {},
          timing: { data: {}, app: {} },
          messages: {},
          position: {},
          openF1: null,
          radio: []
        }));
      }

      const [feeds, openF1] = await Promise.all([
        Promise.all(
          Object.entries(FEED_FILES).map(async ([key, feed]) => [
            key,
            await fetchFeed(session, feed.name, feed.extensions, key === "radio")
          ])
        ),
        fetchOpenF1Stints()
      ]);
      const data = Object.fromEntries(feeds);

      return respond(JSON.stringify({
        ok: true,
        session,
        drivers: data.drivers,
        timing: {
          data: data.timingData,
          app: data.timingAppData
        },
        messages: data.messages,
        position: normalizarPosicoes(data.position),
        openF1,
        radio: normalizarRadio(data.radio, session)
      }));
    } catch (error) {
      console.error("Erro interno no Worker de live timing.", error);
      return respond(JSON.stringify({
        ok: false,
        error: "Erro interno no Worker de live timing."
      }), 500);
    }
  }
};
