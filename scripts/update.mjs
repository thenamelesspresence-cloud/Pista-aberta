// Atualiza site/data/weekends.json (calendário) e site/data/news.json (notícias).
// Precisa de Node 18+. Corre com: node scripts/update.mjs
import { readFile, writeFile } from "node:fs/promises";

const D = new URL("../site/data/", import.meta.url);
const ler = async (f) => JSON.parse(await readFile(new URL(f, D), "utf8"));
const gravar = (f, v) => writeFile(new URL(f, D), JSON.stringify(v, null, 2) + "\n");
const pedir = async (u) => {
  const r = await fetch(u, { headers: { "user-agent": "pista-aberta/1.0" } });
  if (!r.ok) throw new Error(u + " -> " + r.status);
  return r;
};
const decod = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
  .replace(/&nbsp;/gi, " ")
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const atributo = (tag, nome) => {
  const x = tag && tag.match(new RegExp(`(?:^|\\s)${nome}\\s*=\\s*(["'])(.*?)\\1`, "i"));
  return x ? decod(x[2]) : "";
};

const textoHtml = (html) => decod(String(html || ""))
  .replace(/<!\[CDATA\[|\]\]>/g, "")
  .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
  .replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;|&#160;/gi, " ")
  .replace(/\s+/g, " ")
  .trim();

const limitarResumo = (text) => {
  const chars = Array.from(text);
  return chars.length > 220 ? chars.slice(0, 217).join("").trimEnd() + "..." : text;
};

async function detalhesArtigo(url, feedUrl) {
  let artigo;
  try {
    artigo = new URL(url);
    const feed = new URL(feedUrl);
    const host = artigo.hostname.toLowerCase();
    const ipAddress = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":");
    if (artigo.protocol !== "https:" || artigo.hostname !== feed.hostname || artigo.username || artigo.password
      || ipAddress || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
      console.warn("URL do artigo ignorado fora do domínio HTTPS do feed:", url);
      return { image: "", summary: "" };
    }
  } catch (error) {
    console.warn("URL de artigo inválido:", url, error.message);
    return { image: "", summary: "" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(artigo.href, {
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "accept": "text/html",
      },
      redirect: "manual",
      signal: controller.signal,
    });
    if (!response.ok) {
      console.warn("Artigo indisponível:", artigo.href, response.status);
      return { image: "", summary: "" };
    }
    const html = await response.text();
    let image = "";
    for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
      const property = atributo(tag[0], "property").toLowerCase();
      const name = atributo(tag[0], "name").toLowerCase();
      if (property !== "og:image" && name !== "og:image" && property !== "twitter:image" && name !== "twitter:image") continue;
      const content = atributo(tag[0], "content");
      if (!content) continue;
      try {
        const candidate = new URL(content, artigo.href);
        if (candidate.protocol !== "https:") continue;
        image = candidate.href;
        break;
      } catch (error) {
        console.warn("Imagem OG inválida:", artigo.href, error.message);
      }
    }
    const body = (html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [])[1] || html;
    const articleBody = (body.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) || [])[1]
      || (body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [])[1]
      || body;
    const paragraph = [...articleBody.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((match) => textoHtml(match[1]))
      .find(Boolean) || "";
    return { image, summary: limitarResumo(paragraph) };
  } catch (error) {
    const motivo = error.name === "AbortError" ? "timeout aos 5 s" : error.message;
    console.warn("Dados do artigo indisponíveis:", artigo.href, motivo);
    return { image: "", summary: "" };
  } finally {
    clearTimeout(timeout);
  }
}

async function atualizarPilotos() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch("https://api.openf1.org/v1/drivers?session_key=latest", {
      headers: { "user-agent": "pista-aberta/1.0", "accept": "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("OpenF1 -> " + response.status);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("Formato de pilotos OpenF1 inválido.");

    const uniqueDrivers = new Map();
    rows.forEach((driver) => {
      const number = Number(driver.driver_number);
      const name = String(driver.full_name || "").trim();
      if (!Number.isInteger(number) || !name) return;
      const teamColour = String(driver.team_colour || "E10600").replace(/^#/, "");
      uniqueDrivers.set(number, {
        number,
        name,
        firstName: String(driver.first_name || "").trim(),
        lastName: String(driver.last_name || "").trim(),
        acronym: String(driver.name_acronym || "").trim(),
        team: String(driver.team_name || "").trim(),
        teamColour: /^[0-9a-f]{6}$/i.test(teamColour) ? "#" + teamColour : "#E10600",
        headshot: /^https:\/\//i.test(String(driver.headshot_url || "")) ? driver.headshot_url : "",
      });
    });
    const drivers = Array.from(uniqueDrivers.values());
    if (!drivers.length) throw new Error("A OpenF1 não devolveu pilotos.");
    await gravar("drivers.json", drivers);
    console.log("Pilotos OpenF1:", drivers.length);
  } finally {
    clearTimeout(timeout);
  }
}

async function calendario() {
  const j = await (await pedir("https://api.jolpi.ca/ergast/f1/current.json")).json();
  const limite = Date.now() - 3 * 864e5;
  const SESSOES = [
    ["FirstPractice", "Treino Livre 1", 60], ["SecondPractice", "Treino Livre 2", 60],
    ["ThirdPractice", "Treino Livre 3", 60], ["SprintQualifying", "Qualificação Sprint", 45],
    ["Sprint", "Sprint", 30], ["Qualifying", "Qualificação", 60],
  ];
  const dia = new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", day: "numeric", month: "long" });
  const fins = [];
  for (const r of j.MRData.RaceTable.Races) {
    const sessoes = SESSOES.filter(([k]) => r[k]).map(([k, n, d]) => ({ n, t: `${r[k].date}T${r[k].time}`, d }));
    sessoes.push({ n: "Corrida", t: r.time ? `${r.date}T${r.time}` : null, d: 120, race: 1 });
    sessoes.sort((a, b) => (a.t || "9").localeCompare(b.t || "9"));
    if (Date.parse(r.date) < limite) continue;
    fins.push({
      gp: "GP " + r.raceName.replace(/ Grand Prix$/, ""),
      circuit: r.Circuit.circuitName,
      dates: `${dia.format(new Date(sessoes[0].t || r.date))} a ${dia.format(new Date(r.date))}`,
      sessions: sessoes,
    });
  }
  if (fins.length) await gravar("weekends.json", fins.slice(0, 3));
  console.log("Calendário:", fins.length, "fins de semana por vir");
}

async function noticias() {
  const feeds = await ler("feeds.json");
  const itens = [];
  for (const f of feeds) {
    try {
      const xml = await (await pedir(f.url)).text();
      const entries = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)];
      for (const m of entries) {
        const bloco = m[0];
        const campo = (tag) => {
          const x = bloco.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
          return x ? x[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : "";
        };
        const linkTag = (bloco.match(/<link\b[^>]*>/i) || [])[0];
        const u = decod(campo("link") || atributo(linkTag, "href"));
        const t = decod(campo("title"));
        const d = Date.parse(campo("pubDate") || campo("published")) || 0;
        const descricao = decod(campo("description") || campo("content:encoded") || campo("summary") || campo("media:description"));
        const resumo = textoHtml(descricao);
        const videoId = campo("yt:videoId") || (u.match(/[?&]v=([A-Za-z0-9_-]{11})/) || [])[1] || "";
        const mediaTags = [...bloco.matchAll(/<(media:thumbnail|media:content)\b[^>]*>/gi)];
        const mediaImages = mediaTags.map((tag) => {
          const url = atributo(tag[0], "url");
          const type = atributo(tag[0], "type");
          const medium = atributo(tag[0], "medium");
          const width = Number(atributo(tag[0], "width")) || 0;
          const image = tag[1].toLowerCase() === "media:thumbnail" || medium === "image" || /^image\//i.test(type) || /\.(?:jpe?g|png|gif|webp)(?:[?#]|$)/i.test(url);
          return image ? { url, width } : null;
        }).filter((image) => image && image.url).sort((a, b) => b.width - a.width);
        const mediaImage = mediaImages.length ? mediaImages[0].url : "";
        const enclosureTag = (bloco.match(/<enclosure\b[^>]*>/i) || [])[0];
        const enclosureUrl = atributo(enclosureTag, "url");
        const enclosureType = atributo(enclosureTag, "type");
        const descriptionImage = descricao.match(/<img\b[^>]*>/i);
        const image = mediaImage
          || (/^image\//i.test(enclosureType) || /\.(?:jpe?g|png|gif|webp)(?:[?#]|$)/i.test(enclosureUrl) ? enclosureUrl : "")
          || (descriptionImage && (atributo(descriptionImage[0], "src") || atributo(descriptionImage[0], "data-src")))
          || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : "");
        if (!/^https:\/\//.test(u) || !t) continue;
        if (f.filtro && !u.includes(f.filtro)) continue;
        const secureImage = /^https:\/\//i.test(image) ? image : "";
        itens.push({
          t,
          u,
          d,
          nome: f.nome,
          resumo,
          image: secureImage,
          tipo: videoId || f.tipo === "video" ? "video" : "noticia",
          videoId,
          feedUrl: f.url,
        });
      }
    } catch (e) { console.warn("Feed falhou:", f.nome, e.message); }
  }
  if (!itens.length) return console.log("Notícias: nada novo, mantive o ficheiro anterior.");
  itens.sort((a, b) => b.d - a.d);
  const recentes = [
    ...itens.filter((item) => item.tipo !== "video").slice(0, 12),
    ...itens.filter((item) => item.tipo === "video").slice(0, 5),
  ].sort((a, b) => b.d - a.d);
  await Promise.all(recentes.map(async (item) => {
    if (item.tipo === "video" && item.videoId) {
      item.image = `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
    } else if (!item.image || !item.resumo) {
      const detalhes = await detalhesArtigo(item.u, item.feedUrl);
      item.image = item.image || detalhes.image;
      item.resumo = item.resumo || detalhes.summary;
    }
  }));
  await gravar("news.json", recentes.map((i) => ({
    t: i.t,
    u: i.u,
    s: i.nome,
    d: i.d ? new Date(i.d).toISOString() : "",
    summary: i.resumo,
    image: i.image,
    tipo: i.tipo,
    videoId: i.videoId,
  })));
  console.log("Notícias:", Math.min(itens.filter((item) => item.tipo !== "video").length, 12),
    "· vídeos:", Math.min(itens.filter((item) => item.tipo === "video").length, 5));
}

await calendario().catch((e) => console.warn("Calendário falhou:", e.message));
await noticias();
await atualizarPilotos().catch((e) => console.warn("Pilotos OpenF1 falharam:", e.message));
