const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

const LIVE_TIMING_ORIGIN = "https://livetiming.formula1.com";
const FEED_FILES = {
  timingData: "TimingData",
  timingAppData: "TimingAppData",
  drivers: "DriverList",
  messages: "RaceControlMessages"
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

function parseFeed(text) {
  const cleanText = text.replace(/^\uFEFF/, "").trim();
  if (!cleanText) return null;

  try {
    return JSON.parse(cleanText);
  } catch {
    let result = null;
    for (const line of cleanText.split(/\r?\n/)) {
      const separator = line.indexOf("{");
      if (separator < 0) continue;
      try {
        result = mergeObjects(result, JSON.parse(line.slice(separator)));
      } catch {
        continue;
      }
    }
    return result;
  }
}

async function fetchFeed(baseUrl, fileName) {
  for (const extension of [".json", ".jsonStream"]) {
    try {
      const response = await fetch(`${baseUrl}${fileName}${extension}`, {
        headers: { "User-Agent": "Pista Aberta Live Timing" },
        cf: { cacheTtl: 0, cacheEverything: false }
      });
      if (!response.ok) continue;
      const data = parseFeed(await response.text());
      if (data) return data;
    } catch {
      continue;
    }
  }
  return {};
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

    const session = await loadSessionPath();
    if (!session) {
      return respond(JSON.stringify({
        ok: true,
        session: null,
        drivers: {},
        timing: { data: {}, app: {} },
        messages: {}
      }));
    }

    const feeds = await Promise.all(
      Object.entries(FEED_FILES).map(async ([key, fileName]) => [
        key,
        await fetchFeed(session, fileName)
      ])
    );
    const data = Object.fromEntries(feeds);

    return respond(JSON.stringify({
      ok: true,
      session,
      drivers: data.drivers,
      timing: {
        data: data.timingData,
        app: data.timingAppData
      },
      messages: data.messages
    }));
  }
};
