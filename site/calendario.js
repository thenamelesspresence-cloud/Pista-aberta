/* ==========================================================================
   CALENDÁRIO — Passaporte VIP de Paddock & Bilheteira de Fórmula 1
   API de Calendário e Resultados: Jolpica-F1 (https://api.jolpi.ca)
   API de Meteorologia: Open-Meteo (https://api.open-meteo.com)
   ========================================================================== */

(function () {
  "use strict";

  const SVG_ATTR = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="cal-ico"';
  const ICON_GLOBE = `<svg ${SVG_ATTR}><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"></path></svg>`;
  const ICON_CAL = `<svg ${SVG_ATTR}><rect x="3.5" y="5" width="17" height="15.5" rx="2"></rect><path d="M8 3v4M16 3v4M3.5 10h17"></path></svg>`;
  const ICON_PIN = `<svg ${SVG_ATTR}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"></path><circle cx="12" cy="10" r="2.3"></circle></svg>`;

  const API_JOLPICA = "https://api.jolpi.ca/ergast/f1/current";
  const API_OPEN_METEO = "https://api.open-meteo.com/v1/forecast";
  const CACHE_KEY = "pa_calendario_v2";
  const CACHE_TTL_MS = 10 * 60 * 1000;
  const METEO_TTL_MS = 15 * 60 * 1000;

  // Fallback estático com os vencedores já confirmados da temporada de 2026
  const VENCEDORES_FALLBACK_2026 = {
    byRound: {
      "1": { givenName: "George", familyName: "Russell", constructor: "Mercedes" },
      "2": { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      "3": { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      "4": { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      "5": { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      "6": { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" }
    },
    byCircuit: {
      albert_park: { givenName: "George", familyName: "Russell", constructor: "Mercedes" },
      shanghai: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      suzuka: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      miami: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      villeneuve: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      monaco: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      catalunya: { givenName: "Lewis", familyName: "Hamilton", constructor: "Ferrari" },
      red_bull_ring: { givenName: "George", familyName: "Russell", constructor: "Mercedes" },
      silverstone: { givenName: "Charles", familyName: "Leclerc", constructor: "Ferrari" },
      spa: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      hungaroring: { givenName: "Lando", familyName: "Norris", constructor: "McLaren" },
      zandvoort: { givenName: "Lando", familyName: "Norris", constructor: "McLaren" },
      monza: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      madring: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      madrid: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      baku: { givenName: "George", familyName: "Russell", constructor: "Mercedes" },
      bahrain: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" },
      sakhir: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" },
      sepang: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" },
      marina_bay: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" },
      americas: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" },
      rodriguez: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" },
      interlagos: { givenName: "Lando", familyName: "Norris", constructor: "McLaren" },
      vegas: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" },
      las_vegas: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" }
    },
    byKeyword: [
      { termos: ["australia", "australian", "melbourne"], dados: { givenName: "George", familyName: "Russell", constructor: "Mercedes" } },
      { termos: ["china", "chinese", "shanghai"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["japan", "japanese", "suzuka"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["miami"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["canada", "canadian", "montreal"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["monaco", "monte carlo"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["madrid", "madring"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["barcelona", "catalunya", "spain", "spanish"], dados: { givenName: "Lewis", familyName: "Hamilton", constructor: "Ferrari" } },
      { termos: ["austria", "austrian", "spielberg"], dados: { givenName: "George", familyName: "Russell", constructor: "Mercedes" } },
      { termos: ["british", "great britain", "uk", "silverstone"], dados: { givenName: "Charles", familyName: "Leclerc", constructor: "Ferrari" } },
      { termos: ["belgium", "belgian", "spa"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["hungary", "hungarian", "budapest"], dados: { givenName: "Lando", familyName: "Norris", constructor: "McLaren" } },
      { termos: ["dutch", "netherlands", "zandvoort"], dados: { givenName: "Lando", familyName: "Norris", constructor: "McLaren" } },
      { termos: ["italy", "italian", "monza"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["azerbaijan", "baku"], dados: { givenName: "George", familyName: "Russell", constructor: "Mercedes" } },
      { termos: ["bahrain", "sepang", "malaysia", "kuala lumpur"], dados: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" } },
      { termos: ["singapore", "marina bay"], dados: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" } },
      { termos: ["united states", "austin", "usa"], dados: { givenName: "Kimi", familyName: "Antonelli", constructor: "Mercedes" } },
      { termos: ["mexico", "mexican"], dados: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" } },
      { termos: ["sao paulo", "brazil", "brazilian", "interlagos"], dados: { givenName: "Lando", familyName: "Norris", constructor: "McLaren" } },
      { termos: ["las vegas", "vegas"], dados: { givenName: "Max", familyName: "Verstappen", constructor: "Red Bull" } }
    ]
  };

  const SESSOES_DEF = [
    { chave: "FirstPractice", cod: "TL1", nome: "Treino Livre 1", duracaoMin: 60 },
    { chave: "SecondPractice", cod: "TL2", nome: "Treino Livre 2", duracaoMin: 60 },
    { chave: "ThirdPractice", cod: "TL3", nome: "Treino Livre 3", duracaoMin: 60 },
    { chave: "SprintQualifying", cod: "QS", nome: "Qualificação Sprint", duracaoMin: 45 },
    { chave: "Sprint", cod: "SPRINT", nome: "Corrida Sprint", duracaoMin: 60 },
    { chave: "Qualifying", cod: "QUAL", nome: "Qualificação", duracaoMin: 60 }
  ];

  // Formatadores automáticos na hora local do navegador do utilizador (sem forçar timezone)
  const fmtDiaMesAno = new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
  const fmtDiaMes = new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit",
    month: "short"
  });
  const fmtSessaoData = new Intl.DateTimeFormat("pt-PT", {
    weekday: "short",
    day: "2-digit",
    month: "short"
  });
  const fmtHoraLocal = new Intl.DateTimeFormat("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });

  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // fetch com limite de tempo, para o "A preparar…" nunca ficar preso
  async function fetchComTimeout(url, ms) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const t = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 12000) : null;
    try {
      return await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    } catch (e) {
      if (e && e.name === "AbortError") throw new Error("Tempo esgotado ao contactar " + new URL(url, location.href).host);
      throw e;
    } finally {
      if (t) clearTimeout(t);
    }
  }

  function esperar(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function obterInfoFusoLocal() {
    let tz = "Hora local";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Hora local";
    } catch (_) {
      tz = "Hora local";
    }
    const offsetMin = -new Date().getTimezoneOffset();
    const sinal = offsetMin >= 0 ? "+" : "-";
    const absMin = Math.abs(offsetMin);
    const h = Math.floor(absMin / 60);
    const m = absMin % 60;
    const utcStr = m ? `UTC${sinal}${h}:${String(m).padStart(2, "0")}` : `UTC${sinal}${h}`;
    return `${tz} (${utcStr})`;
  }

  function normalizarTexto(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function formatarVencedor(givenName, familyName, constructorName) {
    let g = String(givenName || "").trim();
    const f = String(familyName || "").trim();
    // Mostra "Kimi Antonelli" em vez de "Andrea Kimi Antonelli"
    if (g === "Andrea Kimi" && f === "Antonelli") g = "Kimi";
    const curto = (g && f) ? `${g.charAt(0).toUpperCase()}. ${f.toUpperCase()}` : (f || g || "").toUpperCase();
    const completo = [g, f].filter(Boolean).join(" ");
    return {
      driver: curto,
      fullName: completo || curto,
      constructor: String(constructorName || "").trim()
    };
  }

  function obterFallback2026(race) {
    if (String(race?.season || "2026") !== "2026") return null;

    const circuitId = String(race?.Circuit?.circuitId || "").toLowerCase();
    if (circuitId && VENCEDORES_FALLBACK_2026.byCircuit[circuitId]) {
      const d = VENCEDORES_FALLBACK_2026.byCircuit[circuitId];
      return formatarVencedor(d.givenName, d.familyName, d.constructor);
    }

    const texto = normalizarTexto(
      `${race?.raceName || ""} ${race?.Circuit?.circuitName || ""} ${race?.Circuit?.Location?.locality || ""} ${race?.Circuit?.Location?.country || ""}`
    );
    const matchKw = VENCEDORES_FALLBACK_2026.byKeyword.find(function (item) {
      return item.termos.some(function (t) { return texto.includes(t); });
    });
    if (matchKw) {
      return formatarVencedor(matchKw.dados.givenName, matchKw.dados.familyName, matchKw.dados.constructor);
    }

    const round = String(race?.round || "");
    if (round && VENCEDORES_FALLBACK_2026.byRound[round]) {
      const d = VENCEDORES_FALLBACK_2026.byRound[round];
      return formatarVencedor(d.givenName, d.familyName, d.constructor);
    }

    return null;
  }

  function nomeGP(raceName) {
    return String(raceName || "").replace(/\s+Grand Prix$/i, " GP");
  }

  function dataCorridaMs(race) {
    if (!race?.date) return 0;
    const iso = race.time ? `${race.date}T${race.time}` : `${race.date}T23:59:59Z`;
    const parsed = Date.parse(iso);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function formatarEtapa(race) {
    const round = Number(race?.round);
    return Number.isInteger(round) && round > 0 ? String(round).padStart(2, "0") : "—";
  }

  function separarDataHoraUTC(valor) {
    const ms = Date.parse(valor);
    if (!Number.isFinite(ms)) return null;
    const iso = new Date(ms).toISOString();
    return { date: iso.slice(0, 10), time: iso.slice(11, 19) + "Z" };
  }

  async function obterCalendarioLocal() {
    const resp = await fetchComTimeout("data/weekends.json", 8000);
    if (!resp.ok) {
      throw new Error(`Calendário local (${resp.status})`);
    }

    const finsDeSemana = await resp.json();
    if (!Array.isArray(finsDeSemana) || finsDeSemana.length === 0) {
      throw new Error("Não existem corridas no calendário local.");
    }

    const chavesSessao = {
      "treino livre 1": "FirstPractice",
      "treino livre 2": "SecondPractice",
      "treino livre 3": "ThirdPractice",
      "qualificacao sprint": "SprintQualifying",
      "sprint": "Sprint",
      "qualificacao": "Qualifying"
    };

    const races = finsDeSemana.map(function (fimDeSemana, indice) {
      const sessoes = Array.isArray(fimDeSemana.sessions) ? fimDeSemana.sessions : [];
      const corrida = sessoes.find(function (sessao) {
        return sessao.race || normalizarTexto(sessao.n) === "corrida";
      });
      const dataHoraCorrida = separarDataHoraUTC(corrida?.t);
      if (!dataHoraCorrida) {
        throw new Error(`Data da corrida indisponível: ${fimDeSemana.gp || "Grande Prémio"}`);
      }

      const nome = String(fimDeSemana.gp || "").replace(/^GP\s+/i, "").trim();
      const race = {
        season: dataHoraCorrida.date.slice(0, 4),
        round: String(indice + 1),
        raceName: /\bGrand Prix$/i.test(nome) ? nome : `${nome} Grand Prix`,
        date: dataHoraCorrida.date,
        time: dataHoraCorrida.time,
        Circuit: {
          circuitId: normalizarTexto(fimDeSemana.circuit).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""),
          circuitName: String(fimDeSemana.circuit || ""),
          Location: null
        }
      };

      sessoes.forEach(function (sessao) {
        const chave = chavesSessao[normalizarTexto(sessao.n)];
        const dataHora = separarDataHoraUTC(sessao.t);
        if (chave && dataHora) {
          race[chave] = dataHora;
        }
      });

      return race;
    });

    return {
      ts: Date.now(),
      season: races[0].season,
      races,
      winnersByRound: {},
      winnersByCircuit: {},
      fonte: "local"
    };
  }

  function extrairSessoes(race) {
    const lista = [];
    SESSOES_DEF.forEach(function (def) {
      const s = race[def.chave];
      if (s && s.date) {
        const iso = s.time ? `${s.date}T${s.time}` : null;
        const startMs = iso ? Date.parse(iso) : NaN;
        lista.push({
          cod: def.cod,
          nome: def.nome,
          startMs: Number.isFinite(startMs) ? startMs : null,
          endMs: Number.isFinite(startMs) ? startMs + def.duracaoMin * 60000 : null,
          principal: false
        });
      }
    });

    if (race.date) {
      const iso = race.time ? `${race.date}T${race.time}` : null;
      const startMs = iso ? Date.parse(iso) : NaN;
      lista.push({
        cod: "GP",
        nome: "Corrida",
        startMs: Number.isFinite(startMs) ? startMs : null,
        endMs: Number.isFinite(startMs) ? startMs + 120 * 60000 : null,
        principal: true
      });
    }

    return lista.sort(function (a, b) {
      if (a.startMs == null && b.startMs == null) return 0;
      if (a.startMs == null) return 1;
      if (b.startMs == null) return -1;
      return a.startMs - b.startMs;
    });
  }

  function textoContagem(msRestante) {
    if (msRestante <= 0) return "Fim de semana em curso";
    const dias = Math.floor(msRestante / 86400000);
    const horas = Math.floor((msRestante % 86400000) / 3600000);
    if (dias > 1) return `Faltam ${dias} dias`;
    if (dias === 1) return `Falta 1 dia e ${horas}h`;
    const mins = Math.max(1, Math.floor((msRestante % 3600000) / 60000));
    return horas > 0 ? `Faltam ${horas}h ${mins}m` : `Faltam ${mins} min`;
  }

  function descreverTempoWMO(code) {
    const c = Number(code);
    if (c === 0) return { icone: "☀️", texto: "Céu limpo" };
    if (c === 1) return { icone: "🌤️", texto: "Predominantemente limpo" };
    if (c === 2) return { icone: "⛅", texto: "Parcialmente nublado" };
    if (c === 3) return { icone: "☁️", texto: "Céu muito nublado" };
    if (c === 45 || c === 48) return { icone: "🌫️", texto: "Nevoeiro / neblina" };
    if (c >= 51 && c <= 57) return { icone: "🌦️", texto: "Chuvisco ligeiro" };
    if (c >= 61 && c <= 67) return { icone: "🌧️", texto: "Chuva" };
    if (c >= 71 && c <= 77) return { icone: "❄️", texto: "Neve" };
    if (c >= 80 && c <= 82) return { icone: "🌧️", texto: "Aguaceiros" };
    if (c >= 95) return { icone: "⛈️", texto: "Trovoada" };
    return { icone: "🌡️", texto: "Condições variáveis" };
  }

  async function pedirJolpica(url) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const resp = await fetchComTimeout(url, 12000);
      if (resp.status === 429) {
        await esperar(1200 * (tentativa + 1));
        continue;
      }
      if (!resp.ok) {
        throw new Error(`Jolpica API (${resp.status})`);
      }
      const json = await resp.json();
      return json.MRData;
    }
    throw new Error("Limite temporário de pedidos à API Jolpica-F1.");
  }

  async function pedirListaVencedores(baseUrl) {
    const primeira = await pedirJolpica(`${baseUrl}/results/1.json?limit=100&offset=0`);
    const total = Number(primeira?.total) || 0;
    const corridas = [...(primeira?.RaceTable?.Races || [])];

    for (let offset = 100; offset < total; offset += 100) {
      await esperar(250);
      const pagina = await pedirJolpica(`${baseUrl}/results/1.json?limit=100&offset=${offset}`);
      corridas.push(...(pagina?.RaceTable?.Races || []));
    }

    return corridas;
  }

  async function obterDadosTemporada() {
    let cacheAnterior = null;
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.races) && parsed.races.length) {
          if (Date.now() - parsed.ts < CACHE_TTL_MS) {
            return parsed;
          }
          cacheAnterior = parsed;
        }
      }
    } catch (_) {
      // Ignora erro de storage
    }

    let calData;
    try {
      calData = await pedirJolpica(`${API_JOLPICA}.json?limit=100`);
    } catch (erroApi) {
      console.warn("Jolpica-F1 indisponível; a tentar o calendário local:", erroApi);
      let erroLocal = null;
      try {
        return await obterCalendarioLocal();
      } catch (e) {
        erroLocal = e;
        console.warn("Não foi possível carregar o calendário local:", e);
        if (cacheAnterior) {
          return { ...cacheAnterior, fonte: "cache" };
        }
      }
      throw new Error("API: " + (erroApi && erroApi.message || erroApi) + " · Ficheiro local: " + (erroLocal && erroLocal.message || erroLocal));
    }

    const races = calData?.RaceTable?.Races || [];
    const season = calData?.RaceTable?.season || String(new Date().getFullYear());

    await esperar(250);

    // Vai buscar os vencedores (P1) de todas as corridas concluídas com ?limit=100
    const winnersByRound = {};
    const winnersByCircuit = {};
    let totalApiVencedores = 0;

    try {
      let finishedRaces = await pedirListaVencedores(API_JOLPICA);
      if (!finishedRaces.length && season) {
        await esperar(250);
        finishedRaces = await pedirListaVencedores(`https://api.jolpi.ca/ergast/f1/${encodeURIComponent(season)}`);
      }

      finishedRaces.forEach(function (r) {
        const resultados = r.Results || [];
        const p1 = resultados.find(function (res) { return String(res.position) === "1"; }) || resultados[0];
        if (p1 && p1.Driver) {
          const info = formatarVencedor(p1.Driver.givenName, p1.Driver.familyName, p1.Constructor?.name || "");
          if (r.round != null) {
            winnersByRound[String(r.round)] = info;
          }
          const cid = String(r.Circuit?.circuitId || "").toLowerCase();
          if (cid) {
            winnersByCircuit[cid] = info;
          }
          totalApiVencedores++;
        }
      });
    } catch (err) {
      console.warn("Aviso ao obter vencedores da Jolpica-F1, a usar fallback:", err);
    }

    const payload = { ts: Date.now(), season, races, winnersByRound, winnersByCircuit, fonte: "api" };
    try {
      // Só guarda em cache se já tiver resultados da API ou ainda não houver corridas passadas
      const temCorridaPassada = races.some(function (r) {
        const fim = dataCorridaMs(r) + 3 * 3600000;
        return fim > 0 && Date.now() >= fim;
      });
      if (races.length && (!temCorridaPassada || totalApiVencedores > 0)) {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(payload));
      }
    } catch (_) {
      // Ignora quota
    }
    return payload;
  }

  async function obterMeteorologia(circuit, raceDate) {
    const lat = circuit?.Location?.lat;
    const lon = circuit?.Location?.long;
    if (!lat || !lon) return null;

    const cacheKey = `pa_meteo_${lat}_${lon}_${raceDate}`;
    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached && Date.now() - cached.ts < METEO_TTL_MS) {
          return cached.data;
        }
      }
    } catch (_) {}

    const url = `${API_OPEN_METEO}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}`
      + "&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m"
      + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max"
      + "&timezone=auto&forecast_days=16";

    const resp = await fetchComTimeout(url, 10000);
    if (!resp.ok) throw new Error("Open-Meteo indisponível");
    const json = await resp.json();

    let modo = "atual";
    let resumo = null;

    const idxCorrida = Array.isArray(json.daily?.time) ? json.daily.time.indexOf(raceDate) : -1;
    if (idxCorrida !== -1) {
      modo = "corrida";
      resumo = {
        wmo: descreverTempoWMO(json.daily.weather_code[idxCorrida]),
        tempLabel: `${Math.round(json.daily.temperature_2m_min[idxCorrida])}° / ${Math.round(json.daily.temperature_2m_max[idxCorrida])}°C`,
        chuvaLabel: `${json.daily.precipitation_probability_max[idxCorrida] ?? 0}% prob.`,
        ventoLabel: `${Math.round(json.daily.wind_speed_10m_max[idxCorrida] ?? 0)} km/h`,
        extraLabel: "Previsão para o dia da corrida"
      };
    } else if (json.current) {
      resumo = {
        wmo: descreverTempoWMO(json.current.weather_code),
        tempLabel: `${Math.round(json.current.temperature_2m)} °C`,
        chuvaLabel: `${json.current.precipitation ?? 0} mm`,
        ventoLabel: `${Math.round(json.current.wind_speed_10m ?? 0)} km/h`,
        humidade: `${json.current.relative_humidity_2m ?? "--"}%`,
        extraLabel: "Condições atuais no circuito (previsão diária abre 15 dias antes da prova)"
      };
    }

    if (resumo) {
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: { modo, resumo } }));
      } catch (_) {}
    }

    return resumo ? { modo, resumo } : null;
  }

  function criarCarimboHTML(race, winner, idx) {
    const rotacoes = [-7.5, -4.5, -8.5, -5.5, -6.5, -9];
    const rot = rotacoes[idx % rotacoes.length];
    const dataMs = dataCorridaMs(race);
    const dataFmt = dataMs ? fmtDiaMesAno.format(new Date(dataMs)) : race.date;
    const diaMes = dataMs ? fmtDiaMes.format(new Date(dataMs)) : race.date;
    const local = race.Circuit?.Location;
    const paisCidade = local ? `${local.locality}, ${local.country}` : "";
    const cidade = local?.locality
      ? (local.country ? `${local.locality} (${local.country})` : local.locality)
      : String(race.raceName || "").replace(/\s+Grand Prix$/i, "");
    const piloto = winner ? winner.driver : "Resultado pendente";
    const pilotoCompleto = winner?.fullName || piloto;
    const equipa = winner?.constructor || "";
    const etapa = formatarEtapa(race);

    return `
      <article class="mini-bilhete" data-etapa="${etapa}" aria-label="${esc(race.raceName)} — Vencedor: ${esc(pilotoCompleto)}">
        <div class="mini-corpo" data-etapa="${etapa}">
          <div class="mini-topo">
            <span>Etapa ${etapa} · Passaporte F1</span>
            <span class="mini-serie">FIA-${esc(race.season)}-R${etapa}</span>
          </div>
          <div class="mini-info">
            <h4 class="mini-gp">${esc(nomeGP(race.raceName))}</h4>
            <div class="mini-circuito">
              <strong>${ICON_PIN}${esc(race.Circuit?.circuitName || "")}</strong>
            </div>
          </div>
          <div class="carimbo-vencedor" style="--rot:${rot}deg">
            <span class="carimbo-selo">Concluído</span>
            <span class="carimbo-data">${esc(dataFmt)}</span>
            <span class="carimbo-piloto">${esc(piloto)}</span>
            ${equipa ? `<span class="carimbo-equipa">${esc(equipa)}</span>` : ""}
          </div>
        </div>
        <div class="mini-picotado" aria-hidden="true">
          <span class="mini-entalhe-a"></span>
          <span class="mini-entalhe-b"></span>
        </div>
        <div class="mini-canhoto">
          <div class="mini-canhoto-topo">
            <span>Paddock Club</span>
            <span class="canhoto-admit">Admit One</span>
          </div>
          <div class="mini-canhoto-centro">
            <span class="mini-canhoto-data">${esc(diaMes)}</span>
            <span class="mini-canhoto-local">${esc(cidade)}</span>
          </div>
          <div>
            <div class="canhoto-barcode" aria-hidden="true"></div>
            <div class="mini-canhoto-base">
              <span>Nº ${etapa}</span>
              <span>Gate VVIP</span>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function criarFuturaHTML(race) {
    const dataMs = dataCorridaMs(race);
    const dataFmt = dataMs ? fmtDiaMesAno.format(new Date(dataMs)) : race.date;
    const local = race.Circuit?.Location;
    const paisCidade = local ? `${local.locality}, ${local.country}` : "";

    return `
      <article class="passaporte-cartao futura" data-etapa="${formatarEtapa(race)}">
        <div class="passaporte-topo">
          <span>Etapa ${formatarEtapa(race)} · Agendado</span>
          <span class="passaporte-serie">${esc(dataFmt)}</span>
        </div>
        <div class="passaporte-info">
          <h4 class="passaporte-gp">${esc(nomeGP(race.raceName))}</h4>
          <div class="passaporte-circuito">${esc(race.Circuit?.circuitName || "")}</div>
        </div>
        <div class="passaporte-rodape">
          <span class="passaporte-pais">${esc(paisCidade)}</span>
          <span class="visto-pendente">Visto Pendente</span>
        </div>
      </article>
    `;
  }

  function criarBilheteVIPHTML(race, fusoLocal, concluido) {
    const agoraMs = Date.now();
    const sessoes = extrairSessoes(race);
    const corridaMs = dataCorridaMs(race);
    const primeiraSessaoMs = sessoes[0]?.startMs || corridaMs;
    const intervaloDatas = (primeiraSessaoMs && corridaMs && fmtDiaMes.format(new Date(primeiraSessaoMs)) !== fmtDiaMes.format(new Date(corridaMs)))
      ? `${fmtDiaMes.format(new Date(primeiraSessaoMs))} – ${fmtDiaMesAno.format(new Date(corridaMs))}`
      : (corridaMs ? fmtDiaMesAno.format(new Date(corridaMs)) : race.date);

    const local = race.Circuit?.Location;
    const localTexto = local ? `${local.locality}, ${local.country}` : "";
    const coordsTexto = (local?.lat && local?.long)
      ? `${Number(local.lat).toFixed(4)}°, ${Number(local.long).toFixed(4)}°`
      : "—";

    const sessoesHTML = sessoes.map(function (s) {
      const passada = s.endMs != null && agoraMs >= s.endMs;
      const emPista = s.startMs != null && s.endMs != null && agoraMs >= s.startMs && agoraMs < s.endMs;
      const cls = [
        "sessao-item",
        s.principal ? "principal" : "",
        passada ? "passada" : "",
        emPista ? "a-seguir" : ""
      ].filter(Boolean).join(" ");

      const badge = emPista
        ? '<span class="sessao-tag live">Em pista</span>'
        : (passada ? '<span class="sessao-tag done">Concluída</span>' : (s.principal ? '<span class="sessao-tag">Grande Prémio</span>' : ""));

      const horaTexto = s.startMs ? fmtHoraLocal.format(new Date(s.startMs)) : "A confirmar";
      const diaTexto = s.startMs ? fmtSessaoData.format(new Date(s.startMs)) : race.date;

      return `
        <div class="${cls}">
          <span class="sessao-cod">${esc(s.cod)}</span>
          <div class="sessao-nome">${esc(s.nome)} ${badge}</div>
          <div class="sessao-hora">
            <b>${esc(horaTexto)}</b>
            <span>${esc(diaTexto)}</span>
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="vip-wrap">
        <div class="vip-sec-label">${concluido ? "Última corrida" : "Próxima Corrida"} · Passe VIP de Paddock</div>
        <div class="bilhete-vip" id="bilhete-vip-principal" data-round="${esc(formatarEtapa(race))}">
          <div class="bilhete-topo">
            <div class="bilhete-corpo">
              <div>
                <div class="bilhete-badges">
                  <span class="vip-pill">Paddock VIP Pass</span>
                  <span class="vip-round">Etapa ${formatarEtapa(race)}</span>
                  <span class="vip-countdown">${ICON_CAL}<span>${esc(concluido ? "Corrida concluída" : textoContagem(corridaMs - agoraMs))}</span></span>
                </div>
                <h3 class="bilhete-titulo" style="margin-top:14px">${esc(race.raceName)}</h3>
                <div class="bilhete-circuito-linha">
                  <strong>${ICON_PIN}${esc(race.Circuit?.circuitName || "")}</strong>
                  ${localTexto ? `<span>${esc(localTexto)}</span>` : ""}
                  <span>${esc(intervaloDatas)}</span>
                </div>
              </div>

              <div class="bilhete-rodape-corpo">
                <div class="bilhete-dica">
                  <span class="bilhete-dica-ponto" aria-hidden="true"></span>
                  <span id="vip-dica-texto">Clica ou arrasta no picotado para destacar o canhoto</span>
                </div>
                <button type="button" class="bilhete-acao-btn" id="vip-toggle-btn" aria-expanded="false" aria-controls="vip-detalhes-painel">
                  <span>Destacar Passe</span>
                </button>
              </div>
            </div>

            <div class="bilhete-picotado" id="vip-picotado" title="Clica ou desliza para destacar o canhoto">
              <span class="picotado-entalhe-a" aria-hidden="true"></span>
              <span class="picotado-entalhe-b" aria-hidden="true"></span>
              <button type="button" class="btn-tesoura" id="vip-tesoura-btn" aria-label="Destacar canhoto do bilhete VIP" aria-expanded="false" aria-controls="vip-detalhes-painel">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="6" cy="6" r="3"></circle>
                  <circle cx="6" cy="18" r="3"></circle>
                  <line x1="20" y1="4" x2="8.12" y2="15.88"></line>
                  <line x1="14.47" y1="14.48" x2="20" y2="20"></line>
                  <line x1="8.12" y1="8.12" x2="12" y2="12"></line>
                </svg>
              </button>
            </div>

            <div class="bilhete-canhoto" id="vip-canhoto" role="button" tabindex="0" aria-label="Canhoto do Passe VIP — clicar para destacar">
              <div class="canhoto-topo">
                <span>Paddock Club</span>
                <span class="canhoto-admit">Admit One</span>
              </div>
              <div class="canhoto-centro">
                <span class="canhoto-data">${esc(corridaMs ? fmtDiaMes.format(new Date(corridaMs)) : race.date)}</span>
                <span class="canhoto-local">${esc(local?.locality ? (local.country ? `${local.locality} (${local.country})` : local.locality) : String(race.raceName || "").replace(/\s+Grand Prix$/i, ""))}</span>
                <span class="canhoto-selo-rasgado">Destacado ✓</span>
              </div>
              <div>
                <div class="canhoto-barcode" aria-hidden="true"></div>
                <div class="canhoto-topo" style="margin-top:6px">
                  <span>Nº ${formatarEtapa(race)}</span>
                  <span>Gate VVIP</span>
                </div>
              </div>
            </div>
          </div>

          <div class="bilhete-detalhes" id="vip-detalhes-painel">
            <div class="bilhete-detalhes-inner">
              <div class="bilhete-detalhes-grid">
                <div class="det-bloco">
                  <div class="det-bloco-head">
                    <h4>Horários das Sessões</h4>
                    <span>Hora local · ${esc(fusoLocal)}</span>
                  </div>
                  <div class="sessoes-lista">
                    ${sessoesHTML}
                  </div>
                </div>

                <div class="det-lado-direito">
                  <div class="det-bloco">
                    <div class="det-bloco-head">
                      <h4>Circuito &amp; Localização</h4>
                      <span>Dados oficiais</span>
                    </div>
                    <div class="circuito-info-box">
                      <div class="circuito-dado largo">
                        <small>Nome do Circuito</small>
                        <strong>${esc(race.Circuit?.circuitName || "—")}</strong>
                      </div>
                      <div class="circuito-dado">
                        <small>Cidade / País</small>
                        <strong>${esc(localTexto || "—")}</strong>
                      </div>
                      <div class="circuito-dado">
                        <small>Coordenadas</small>
                        <strong>${esc(coordsTexto)}</strong>
                      </div>
                    </div>
                  </div>

                  <div class="det-bloco">
                    <div class="det-bloco-head">
                      <h4>Previsão Meteorológica</h4>
                      <span>Open-Meteo</span>
                    </div>
                    <div class="meteo-resumo" id="vip-meteo-box">
                      <div class="meteo-hero">
                        <div class="meteo-icone">🌤️</div>
                        <div class="meteo-desc">
                          <b>A carregar previsão…</b>
                          <span>A consultar coordenadas do circuito</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderizarMeteorologia(box, dados) {
    if (!box) return;
    if (!dados || !dados.resumo) {
      box.innerHTML = `
        <div class="meteo-hero">
          <div class="meteo-icone">📡</div>
          <div class="meteo-desc">
            <b>Previsão indisponível</b>
            <span>Não foi possível obter os dados da Open-Meteo neste momento.</span>
          </div>
        </div>
      `;
      return;
    }

    const r = dados.resumo;
    box.innerHTML = `
      <div class="meteo-hero">
        <div class="meteo-icone" aria-hidden="true">${r.wmo.icone}</div>
        <div class="meteo-desc">
          <b>${esc(r.wmo.texto)}</b>
          <span>${esc(r.extraLabel)}</span>
        </div>
      </div>
      <div class="meteo-metricas">
        <div class="meteo-cel">
          <small>${dados.modo === "corrida" ? "Mín / Máx" : "Temperatura"}</small>
          <b>${esc(r.tempLabel)}</b>
        </div>
        <div class="meteo-cel">
          <small>Precipitação</small>
          <b>${esc(r.chuvaLabel)}</b>
        </div>
        <div class="meteo-cel">
          <small>Vento</small>
          <b>${esc(r.ventoLabel)}</b>
        </div>
      </div>
    `;
  }

  function configurarInteracaoBilhete(bilhete, nextRace) {
    const toggleBtn = document.getElementById("vip-toggle-btn");
    const tesouraBtn = document.getElementById("vip-tesoura-btn");
    const canhoto = document.getElementById("vip-canhoto");
    const picotado = document.getElementById("vip-picotado");
    const dicaTexto = document.getElementById("vip-dica-texto");
    const meteoBox = document.getElementById("vip-meteo-box");

    let meteoCarregada = false;
    function carregarMeteoSeNecessario() {
      if (meteoCarregada || !nextRace?.Circuit) return;
      meteoCarregada = true;
      obterMeteorologia(nextRace.Circuit, nextRace.date)
        .then(function (dados) { renderizarMeteorologia(meteoBox, dados); })
        .catch(function () { renderizarMeteorologia(meteoBox, null); });
    }

    function definirRasgado(aberto) {
      bilhete.classList.toggle("rasgado", aberto);
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-expanded", String(aberto));
        toggleBtn.querySelector("span").textContent = aberto ? "Repor Bilhete" : "Destacar Passe";
      }
      if (tesouraBtn) {
        tesouraBtn.setAttribute("aria-expanded", String(aberto));
      }
      if (dicaTexto) {
        dicaTexto.textContent = aberto
          ? "Passe VIP destacado · Horários convertidos para a tua hora local"
          : "Clica ou arrasta no picotado para destacar o canhoto";
      }
      if (aberto) {
        carregarMeteoSeNecessario();
      }
    }

    function alternar() {
      definirRasgado(!bilhete.classList.contains("rasgado"));
    }

    if (toggleBtn) toggleBtn.addEventListener("click", alternar);
    if (tesouraBtn) tesouraBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      alternar();
    });
    if (canhoto) {
      canhoto.addEventListener("click", alternar);
      canhoto.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          alternar();
        }
      });
    }

    // Suporte para arrastar/deslizar no picotado (rato e toque)
    if (picotado && canhoto) {
      let arrastando = false;
      let startX = 0;
      let startY = 0;
      let deslocamento = 0;

      picotado.addEventListener("pointerdown", function (e) {
        if (e.target.closest("button")) return;
        arrastando = true;
        startX = e.clientX;
        startY = e.clientY;
        deslocamento = 0;
        bilhete.classList.add("arrastando");
        if (picotado.setPointerCapture) {
          try { picotado.setPointerCapture(e.pointerId); } catch (_) {}
        }
      });

      picotado.addEventListener("pointermove", function (e) {
        if (!arrastando) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        deslocamento = Math.hypot(dx, dy);
        const prog = Math.min(1, deslocamento / 60);
        const mobile = window.innerWidth < 768;
        if (!bilhete.classList.contains("rasgado")) {
          if (mobile) {
            canhoto.style.transform = `translate3d(0, ${prog * 14}px, 0) rotate(${prog * 1.6}deg)`;
          } else {
            canhoto.style.transform = `translate3d(${prog * 18}px, ${prog * 6}px, 0) rotate(${prog * 3.8}deg)`;
          }
        }
      });

      function terminarArrasto() {
        if (!arrastando) return;
        arrastando = false;
        bilhete.classList.remove("arrastando");
        canhoto.style.transform = "";
        if (deslocamento >= 24 || deslocamento < 6) {
          alternar();
        }
      }

      picotado.addEventListener("pointerup", terminarArrasto);
      picotado.addEventListener("pointercancel", terminarArrasto);
    }

    // Pré-carrega meteorologia em segundo plano de forma leve para abertura instantânea
    carregarMeteoSeNecessario();
  }

  async function iniciarCalendario() {
    const raiz = document.getElementById("calendario-app");
    if (!raiz) return;

    raiz.classList.add("cal-root");
    raiz.innerHTML = `<div class="cal-estado"><strong>A preparar Passaporte VIP de Paddock…</strong>A obter o calendário oficial, com dados locais de apoio se a API estiver indisponível.</div>`;

    try {
      const { season, races, winnersByRound, winnersByCircuit, fonte } = await obterDadosTemporada();
      if (!races.length) {
        raiz.innerHTML = `<div class="cal-estado"><strong>Calendário indisponível</strong>Ainda não existem Grandes Prémios publicados para esta temporada.</div>`;
        return;
      }

      const agoraMs = Date.now();
      const passadas = [];
      let proxima = null;
      const futuras = [];

      races.forEach(function (race) {
        const fimCorridaMs = dataCorridaMs(race) + 3 * 3600000;
        const cid = String(race.Circuit?.circuitId || "").toLowerCase();
        const vencedorApi = (winnersByRound && winnersByRound[String(race.round)])
          || (cid && winnersByCircuit && winnersByCircuit[cid])
          || null;
        const jaPassou = Boolean(vencedorApi) || (fimCorridaMs > 0 && agoraMs >= fimCorridaMs);
        const vencedor = vencedorApi || (jaPassou ? obterFallback2026(race) : null);

        if (jaPassou) {
          passadas.push({ race, vencedor });
        } else if (!proxima) {
          proxima = race;
        } else {
          futuras.push(race);
        }
      });

      const fusoLocal = obterInfoFusoLocal();
      let filtroAtual = "todos";

      function desenhar() {
        const mostrarCarimbos = filtroAtual === "todos" || filtroAtual === "passadas";
        const mostrarProximas = filtroAtual === "todos" || filtroAtual === "proximas";

        // Sem próxima corrida (época terminada): o bilhete mostra a última corrida
        const ultima = !proxima && passadas.length ? passadas[passadas.length - 1].race : null;
        const vipRace = proxima || (filtroAtual === "todos" ? ultima : null);
        const vipHTML = (mostrarProximas && vipRace)
          ? criarBilheteVIPHTML(vipRace, fusoLocal, !proxima)
          : (!proxima && mostrarProximas
            ? `<div class="cal-estado" style="margin-bottom:28px"><strong>Temporada ${esc(season)} Concluída</strong>Todos os Grandes Prémios desta época já receberam o carimbo oficial no passaporte.</div>`
            : "");

        const carimbosHTML = mostrarCarimbos ? `
          <div class="passaporte-sec-header">
            <h3>Passaporte de Corridas · Carimbos</h3>
            <span>${passadas.length} de ${races.length} Grandes Prémios concluídos</span>
          </div>
          ${passadas.length
            ? `<div class="passaporte-grelha mini-grelha">${passadas.map(function (item, idx) {
                return criarCarimboHTML(item.race, item.vencedor, idx);
              }).join("")}</div>`
            : `<div class="cal-estado"><strong>Sem carimbos ainda</strong>O primeiro Grande Prémio da época está prestes a começar.</div>`
          }
        ` : "";

        const futurasHTML = (mostrarProximas && futuras.length) ? `
          <div class="passaporte-sec-header">
            <h3>Próximas Etapas no Passaporte</h3>
            <span>${futuras.length} corrida${futuras.length > 1 ? "s" : ""} após o próximo GP</span>
          </div>
          <div class="passaporte-grelha">
            ${futuras.map(criarFuturaHTML).join("")}
          </div>
        ` : "";

        raiz.innerHTML = `
          <div class="cal-toolbar">
            <div class="cal-meta">
              <strong>Temporada ${esc(season)}</strong>
              <span>${passadas.length}/${races.length} carimbos</span>
              ${fonte === "local" ? '<span class="cal-aviso-fallback">API indisponível · calendário local</span>' : ""}
              ${fonte === "cache" ? '<span class="cal-aviso-fallback">API indisponível · últimos dados guardados</span>' : ""}
              <span class="cal-tz-chip">${ICON_GLOBE}${esc(fusoLocal)}</span>
            </div>
            <div class="cal-filtros" role="tablist" aria-label="Filtrar corridas">
              <button type="button" class="cal-filtro-btn ${filtroAtual === "todos" ? "ativo" : ""}" data-filtro="todos">Tudo (${races.length})</button>
              <button type="button" class="cal-filtro-btn ${filtroAtual === "passadas" ? "ativo" : ""}" data-filtro="passadas">Carimbos (${passadas.length})</button>
              <button type="button" class="cal-filtro-btn ${filtroAtual === "proximas" ? "ativo" : ""}" data-filtro="proximas">Por Realizar (${(proxima ? 1 : 0) + futuras.length})</button>
            </div>
          </div>
          ${vipHTML}
          ${carimbosHTML}
          ${futurasHTML}
        `;

        raiz.querySelectorAll(".cal-filtro-btn").forEach(function (btn) {
          btn.addEventListener("click", function () {
            filtroAtual = btn.dataset.filtro || "todos";
            desenhar();
          });
        });

        const bilhete = document.getElementById("bilhete-vip-principal");
        if (bilhete && vipRace) {
          configurarInteracaoBilhete(bilhete, vipRace);
        }
      }

      desenhar();
    } catch (erro) {
      console.error("Erro no calendário VIP:", erro);
      raiz.innerHTML = `
        <div class="cal-estado">
          <strong>Não foi possível carregar o calendário</strong>
          <span>${esc(erro.message || "Verifica a tua ligação à internet.")}</span><br>
          <button type="button" class="cal-retry-btn" id="cal-retry-btn">Tentar novamente</button>
        </div>
      `;
      const retry = document.getElementById("cal-retry-btn");
      if (retry) retry.addEventListener("click", iniciarCalendario);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciarCalendario);
  } else {
    iniciarCalendario();
  }
})();