const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

const LIVE_TIMING_ORIGIN = "https://livetiming.formula1.com";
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
  drivers: { name: "DriverList", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  messages: { name: "RaceControlMessages", extensions: [".z.jsonStream", ".jsonStream", ".json"] },
  position: { name: "Position", extensions: [".z.jsonStream", ".jsonStream"] },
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

async function fetchFeed(baseUrl, fileName, extensions, acumularHistoricoRadio = false) {
  for (const extension of extensions) {
    try {
      const response = await fetch(`${baseUrl}${fileName}${extension}`, {
        headers: { "User-Agent": "Pista Aberta Live Timing" },
        cf: { cacheTtl: 0, cacheEverything: false }
      });
      if (!response.ok) continue;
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
