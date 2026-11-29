const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store"
};

const LIVE_TIMING_ORIGIN = "https://livetiming.formula1.com";
const F1_SIGNALR_ORIGIN = "https://livetiming.formula1.com/signalr";
const F1_SIGNALR_CONNECTION_DATA = '[{"name":"Streaming"}]';
const OPENF1_API_ORIGIN = "https://api.openf1.org/v1";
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

function respond(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8"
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
    cache: "no-store",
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
        cache: "no-store",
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

async function fetchOpenF1Array(path) {
  try {
    const response = await fetch(`${OPENF1_API_ORIGIN}${path}`, {
      headers: { "Accept": "application/json" },
      cf: { cacheTtl: 10, cacheEverything: true }
    });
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

async function proxyOpenF1(url, endpoint) {
  const upstreamUrl = `${OPENF1_API_ORIGIN}/${endpoint}${url.search}`;
  try {
    const response = await fetch(upstreamUrl, {
      headers: { "Accept": "application/json" },
      cf: { cacheTtl: 10, cacheEverything: true }
    });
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
  let state = null;
  if (/\bRED\b/.test(text) || code === "5") state = "red";
  else if (code === "6" || /VSC|VIRTUAL SAFETY CAR/.test(text) && !/ENDING|ENDED|CLEAR/.test(text)) state = "vsc";
  else if (code === "4" || /SAFETY ?CAR|SC DEPLOYED/.test(text) && !/ENDING|ENDED|CLEAR/.test(text)) state = "sc";
  else if (/YELLOW/.test(text) || code === "2") state = "yellow";
  else if (/GREEN|ALL CLEAR|TRACK CLEAR|VSC ENDING/.test(text) || ["1", "3", "7"].includes(code)) state = "green";
  return { code, message, state };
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

function identificarFeedSignalR(nome) {
  const normalizado = String(nome || "").toLowerCase();
  if (normalizado === "timingdata") return "timingData";
  if (normalizado === "timingappdata") return "timingAppData";
  if (normalizado === "driverlist") return "drivers";
  if (normalizado === "trackstatus") return "trackStatus";
  if (normalizado === "racecontrolmessages") return "messages";
  if (normalizado === "weatherdata") return "weather";
  if (normalizado === "position") return "position";
  if (normalizado === "position.z") return "positionZ";
  if (normalizado === "sessioninfo") return "sessionInfo";
  return null;
}

function recolherFeedsSignalR(valor, feeds) {
  if (!valor || typeof valor !== "object") return;
  if (Array.isArray(valor)) {
    for (let index = 0; index < valor.length; index++) {
      const feed = identificarFeedSignalR(valor[index]);
      if (feed && index + 1 < valor.length) {
        feeds[feed] = mergeObjects(feeds[feed], valor[index + 1]);
        index++;
      } else {
        recolherFeedsSignalR(valor[index], feeds);
      }
    }
    return;
  }

  for (const [nome, conteudo] of Object.entries(valor)) {
    const feed = identificarFeedSignalR(nome);
    if (feed) feeds[feed] = mergeObjects(feeds[feed], conteudo);
    if (nome.toLowerCase() === "position" && typeof conteudo?.z === "string") {
      feeds.positionZ = conteudo.z;
    }
    recolherFeedsSignalR(conteudo, feeds);
  }
}

async function fetchF1SignalRLive() {
  const negotiateUrl = new URL(`${F1_SIGNALR_ORIGIN}/negotiate`);
  negotiateUrl.searchParams.set("connectionData", F1_SIGNALR_CONNECTION_DATA);
  negotiateUrl.searchParams.set("clientProtocol", "1.5");

  const negotiateResponse = await fetch(negotiateUrl, {
    headers: {
      "Accept": "application/json",
      "Origin": "https://www.formula1.com",
      "Referer": "https://www.formula1.com/",
      "User-Agent": "BestHTTP"
    },
    cache: "no-store",
    cf: { cacheTtl: 0, cacheEverything: false }
  });
  if (!negotiateResponse.ok) {
    throw new Error(`SignalR negotiate respondeu com HTTP ${negotiateResponse.status}.`);
  }

  const negotiate = await negotiateResponse.json();
  const connectionToken = negotiate.ConnectionToken || negotiate.connectionToken;
  if (typeof connectionToken !== "string" || !connectionToken) {
    throw new Error("SignalR negotiate não devolveu ConnectionToken.");
  }

  const cookies = typeof negotiateResponse.headers.getSetCookie === "function"
    ? negotiateResponse.headers.getSetCookie()
    : [negotiateResponse.headers.get("set-cookie") || ""];
  const cookie = cookies
    .map(value => value.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
  const connectUrl = new URL(`${F1_SIGNALR_ORIGIN}/connect`);
  connectUrl.searchParams.set("transport", "webSockets");
  connectUrl.searchParams.set("clientProtocol", "1.5");
  connectUrl.searchParams.set("connectionToken", connectionToken);
  connectUrl.searchParams.set("connectionData", F1_SIGNALR_CONNECTION_DATA);

  const headers = {
    "Upgrade": "websocket",
    "User-Agent": "BestHTTP",
    "Accept-Encoding": "gzip,identity",
    "Origin": "https://www.formula1.com",
    "Referer": "https://www.formula1.com/"
  };
  if (cookie) headers.Cookie = cookie;

  const connectResponse = await fetch(connectUrl, {
    headers,
    cache: "no-store",
    cf: { cacheTtl: 0, cacheEverything: false }
  });
  const ws = connectResponse.webSocket;
  if (!ws) {
    throw new Error(`SignalR connect não abriu WebSocket (HTTP ${connectResponse.status}).`);
  }

  const feeds = {};
  let timeoutId;
  ws.accept();
  let finishSnapshot;
  const snapshot = new Promise(resolve => {
    finishSnapshot = resolve;
    timeoutId = setTimeout(resolve, 1200);
    ws.addEventListener("message", event => {
      const texto = typeof event.data === "string"
        ? event.data
        : event.data instanceof ArrayBuffer
          ? new TextDecoder().decode(event.data)
          : "";
      for (const frame of texto.split("\x1e")) {
        if (!frame.trim()) continue;
        try {
          const packet = JSON.parse(frame);
          recolherFeedsSignalR(packet, feeds);
          if (packet && Object.prototype.hasOwnProperty.call(packet, "R")) finishSnapshot();
        } catch (error) {
          console.warn("Não foi possível interpretar uma mensagem SignalR da F1.", error);
        }
      }
    });
    ws.addEventListener("error", resolve, { once: true });
    ws.addEventListener("close", resolve, { once: true });
  });

  try {
    ws.send(`${JSON.stringify({
      H: "Streaming",
      M: "Subscribe",
      A: [[
        "Heartbeat", "Position.z", "TimingData", "TimingAppData", "WeatherData",
        "TrackStatus", "DriverList", "RaceControlMessages", "SessionInfo", "LapCount"
      ]],
      I: 1
    })}\x1e`);
    await snapshot;
  } finally {
    clearTimeout(timeoutId);
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close(1000, "Snapshot recebido");
    }
  }

  let position = feeds.position;
  if (typeof feeds.positionZ === "string" && feeds.positionZ) {
    try {
      position = parseFeed(await decompressFeed(feeds.positionZ));
    } catch (error) {
      console.warn("Não foi possível descomprimir Position.z do SignalR.", error);
    }
  }

  if (!Object.keys(feeds).length) return null;
  const sessionInfo = feeds.sessionInfo || {};
  return {
    ok: true,
    source: "f1-live",
    active: true,
    sessionInfo: {
      status: "active",
      name: sessionInfo.Name || sessionInfo.name || sessionInfo.Type || sessionInfo.type || ""
    },
    drivers: feeds.drivers || {},
    timing: {
      data: feeds.timingData || {},
      app: feeds.timingAppData || {}
    },
    trackStatus: normalizarEstadoTrackStatus(feeds.trackStatus || {}),
    messages: normalizarMensagens(feeds.messages || {}),
    position: normalizarPosicoes(position || {}),
    weather: normalizarMeteorologia(feeds.weather || {}),
    openF1: {
      stints: normalizarStintsTimingApp(feeds.timingAppData || {}),
      laps: []
    },
    estimatedResumeTime: null,
    radio: []
  };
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

function sessaoF1Ativa(info) {
  const status = String(info?.SessionStatus || info?.sessionStatus || "").toLowerCase();
  return ["started", "active", "live", "running"].includes(status);
}

async function obterPayloadF1Live() {
  try {
    const signalR = await fetchF1SignalRLive();
    if (signalR) return signalR;
  } catch (error) {
    console.warn("SignalR da F1 indisponível; a tentar os feeds estáticos.", error);
  }

  let info;
  try {
    info = await obterSessionInfoF1();
  } catch (error) {
    console.warn("Não foi possível obter SessionInfo da F1.", error);
    return { debugError: error instanceof Error ? error.message : String(error) };
  }
  if (!sessaoF1Ativa(info)) return null;

  const baseUrl = construirBaseUrlSessao(info.Path);
  const feeds = await Promise.all(
    Object.entries(FEED_FILES).map(async ([key, feed]) => [
      key,
      await fetchF1Feed(baseUrl, feed.name, key === "radio")
    ])
  );
  const data = Object.fromEntries(feeds);

  return {
    ok: true,
    source: "f1-live",
    active: true,
    sessionInfo: {
      path: info.Path,
      status: info.SessionStatus || info.sessionStatus || "",
      name: info.Name || info.name || ""
    },
    drivers: data.drivers,
    timing: {
      data: data.timingData,
      app: data.timingAppData
    },
    trackStatus: normalizarEstadoTrackStatus(data.trackStatus),
    messages: normalizarMensagens(data.messages),
    position: normalizarPosicoes(data.position),
    weather: normalizarMeteorologia(data.weather),
    openF1: {
      stints: normalizarStintsTimingApp(data.timingAppData),
      laps: []
    },
    estimatedResumeTime: null,
    radio: normalizarRadio(data.radio, baseUrl)
  };
}

async function obterFallbackUltimaSessaoOpenF1() {
  const agora = Date.now();
  let sessao = null;
  for (const ano of [new Date(agora).getFullYear(), new Date(agora).getFullYear() - 1, new Date(agora).getFullYear() - 2]) {
    const sessoes = await fetchOpenF1Array(`/sessions?year=${ano}`);
    sessao = (sessoes || [])
      .filter(item => item.session_key != null && item.date_end && Date.parse(item.date_end) <= agora)
      .sort((a, b) => Date.parse(b.date_end) - Date.parse(a.date_end))[0] || null;
    if (sessao) break;
  }
  if (!sessao) {
    return {
      ok: true,
      source: "unavailable",
      active: false,
      openF1: { positions: [], stints: [], drivers: [], laps: [], messages: [], weather: [] },
      radio: []
    };
  }

  const sessionKey = String(sessao.session_key);
  const filtro = `?session_key=${encodeURIComponent(sessionKey)}`;
  const [positions, stints, drivers, laps, messages, weather, radio] = await Promise.all([
    fetchOpenF1Array(`/position${filtro}`),
    fetchOpenF1Array(`/stints${filtro}`),
    fetchOpenF1Array(`/drivers${filtro}`),
    fetchOpenF1Array(`/laps${filtro}`),
    fetchOpenF1Array(`/race_control${filtro}`),
    fetchOpenF1Array(`/weather${filtro}`),
    fetchOpenF1Array(`/team_radio${filtro}`)
  ]);
  return {
    ok: true,
    source: "openf1-fallback",
    active: false,
    sessionInfo: {
      sessionKey,
      name: sessao.session_name || sessao.session_type || "",
      dateEnd: sessao.date_end
    },
    timing: { data: {}, app: {} },
    drivers: {},
    trackStatus: null,
    messages: messages || [],
    position: {},
    weather: weather?.at(-1) || null,
    openF1: {
      positions: positions || [],
      stints: stints || [],
      drivers: drivers || [],
      laps: laps || [],
      messages: messages || [],
      weather: weather || [],
      sessionKey
    },
    radio: radio || []
  };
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
      if (url.pathname === "/f1-live") {
        const livePayload = await obterPayloadF1Live();
        if (livePayload?.source === "f1-live") {
          return respond(JSON.stringify(livePayload));
        }

        const fallback = await obterFallbackUltimaSessaoOpenF1();
        if (livePayload?.debugError) fallback.debugError = livePayload.debugError;
        return respond(JSON.stringify(fallback));
      }

      if (url.pathname !== "/" && url.pathname !== "") {
        const match = url.pathname.match(/^\/v1\/([a-z_]+)\/?$/);
        const endpoint = match?.[1];
        if (!endpoint || !OPENF1_PROXY_ENDPOINTS.has(endpoint)) {
          return respond(JSON.stringify({ ok: false, error: "Endpoint não permitido." }), 404);
        }
        return await proxyOpenF1(url, endpoint);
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
