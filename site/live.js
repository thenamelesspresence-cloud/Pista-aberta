document.addEventListener("DOMContentLoaded", function () {
  const URL_CALENDARIO = "https://api.jolpi.ca/ergast/f1/current.json";
  const URL_METEO = "https://api.open-meteo.com/v1/forecast";
  const URL_MAPAS = "https://raw.githubusercontent.com/bacinger/f1-circuits/master/circuits/";
  const URL_OPENF1_BASE = "https://api.openf1.org/v1";
  const WORKER_URL = 'https://workers.dev';

  const INFO_CIRCUITOS = {
    bahrain: { curvas: 15, termos: ["sakhir", "bahrain"] },
    jeddah: { curvas: 27, termos: ["jeddah", "saudi arabia"] },
    albert_park: { curvas: 14, termos: ["melbourne", "albert park"] },
    suzuka: { curvas: 18, termos: ["suzuka"] },
    shanghai: { curvas: 16, termos: ["shanghai"] },
    miami: { curvas: 19, termos: ["miami"] },
    imola: { curvas: 19, termos: ["imola"] },
    monaco: { curvas: 19, termos: ["monte carlo", "monaco"] },
    villeneuve: { curvas: 14, termos: ["montreal", "villeneuve"] },
    catalunya: { curvas: 14, termos: ["catalunya", "barcelona", "montmelo"] },
    red_bull_ring: { curvas: 10, termos: ["spielberg", "red bull ring"] },
    silverstone: { curvas: 18, termos: ["silverstone"] },
    hungaroring: { curvas: 14, termos: ["hungaroring", "budapest"] },
    spa: { curvas: 19, termos: ["spa", "francorchamps"] },
    zandvoort: { curvas: 14, termos: ["zandvoort"] },
    monza: { curvas: 11, termos: ["monza"] },
    baku: { curvas: 20, termos: ["baku"] },
    marina_bay: { curvas: 19, termos: ["marina bay", "singapore"] },
    americas: { curvas: 20, termos: ["austin", "americas"] },
    rodriguez: { curvas: 17, termos: ["mexico city", "rodriguez"] },
    interlagos: { curvas: 15, termos: ["interlagos", "sao paulo"] },
    vegas: { curvas: 17, termos: ["las vegas", "vegas"] },
    losail: { curvas: 16, termos: ["lusail", "losail", "qatar"] },
    yas_marina: { curvas: 16, termos: ["yas marina", "yas island", "abu dhabi"] },
    madring: { curvas: 22, termos: ["madring", "madrid"] }
  };

  const MAPA_CIRCUITOS = {
    bahrain: "bh-2002",
    jeddah: "sa-2021",
    albert_park: "au-1953",
    suzuka: "jp-1962",
    shanghai: "cn-2004",
    miami: "us-2022",
    imola: "it-1953",
    monaco: "mc-1929",
    villeneuve: "ca-1978",
    catalunya: "es-1991",
    red_bull_ring: "at-1969",
    silverstone: "gb-1948",
    hungaroring: "hu-1986",
    spa: "be-1925",
    zandvoort: "nl-1948",
    monza: "it-1922",
    baku: "az-2016",
    marina_bay: "sg-2008",
    americas: "us-2012",
    rodriguez: "mx-1962",
    interlagos: "br-1940",
    vegas: "us-2023",
    losail: "qa-2004",
    yas_marina: "ae-2009"
  };

  const badgeEstado = document.getElementById("badge-estado");
  const nomeGP = document.getElementById("nome-gp");
  const nomeSessao = document.getElementById("nome-sessao");
  const cronometro = document.getElementById("cronometro");
  const mapaPista = document.getElementById("mapa-pista");
  const infoCurvas = document.getElementById("info-curvas");
  const tempAr = document.getElementById("temp-ar");
  const tempPista = document.getElementById("temp-pista");
  const chuva = document.getElementById("chuva");
  const humidade = document.getElementById("humidade");
  const vento = document.getElementById("vento");
  const localidade = document.getElementById("localidade");
  const nomeCircuito = document.getElementById("nome-circuito");
  const listaDirecao = document.getElementById("lista-direcao");
  const listaResumo = document.getElementById("lista-resumo");
  const liveStandingsBody = document.getElementById("live-standings-body");
  const liveControlMessages = document.getElementById("live-control-messages");
  const liveTimingStatus = document.getElementById("live-timing-status");
  const liveSourceBadge = document.getElementById("live-source-badge");

  let zoomAtual = 1;
  let panX = 0;
  let panY = 0;
  let panZoomLigado = false;
  let liveTimingRequestAtiva = false;
  let openF1FallbackCache = null;
  let openF1FallbackAttemptedAt = 0;
  let openF1NextRequestAt = 0;

  function valorFeed(valor) {
    if (valor && typeof valor === "object") return valor.Value ?? valor.value ?? "";
    return valor ?? "";
  }

  function obterLinhasTiming(payload) {
    const linhas = payload?.timing?.data?.Lines || payload?.timing?.data?.lines;
    return linhas && typeof linhas === "object" ? linhas : {};
  }

  function obterStintsTiming(payload, driverNumber) {
    const linhas = payload?.timing?.app?.Lines || payload?.timing?.app?.lines || {};
    const stints = linhas[driverNumber]?.Stints || linhas[driverNumber]?.stints || [];
    return Array.isArray(stints) && stints.length ? stints[stints.length - 1] : null;
  }

  function obterComposto(compound) {
    const valor = String(compound || "").toUpperCase();
    if (valor.includes("SOFT") || valor === "S") return { label: "S", classe: "soft" };
    if (valor.includes("MEDIUM") || valor === "M") return { label: "M", classe: "medium" };
    if (valor.includes("HARD") || valor === "H") return { label: "H", classe: "hard" };
    if (valor.includes("INTER")) return { label: "I", classe: "inter" };
    if (valor.includes("WET")) return { label: "W", classe: "wet" };
    return { label: valor || "—", classe: "" };
  }

  function adicionarCelula(linha, valor, classe) {
    const celula = document.createElement("td");
    if (classe) celula.className = classe;
    celula.textContent = String(valor ?? "—");
    linha.appendChild(celula);
    return celula;
  }

  function renderizarClassificacao(classificados) {
    if (!classificados.length) {
      liveStandingsBody.replaceChildren();
      const linhaVazia = document.createElement("tr");
      const celula = document.createElement("td");
      celula.className = "live-empty";
      celula.colSpan = 6;
      celula.textContent = "A aguardar a classificação da última sessão disponível.";
      linhaVazia.appendChild(celula);
      liveStandingsBody.appendChild(linhaVazia);
      return;
    }

    liveStandingsBody.replaceChildren();
    classificados.forEach(piloto => {
      const tr = document.createElement("tr");
      adicionarCelula(tr, piloto.position, "live-position");

      const equipaCell = document.createElement("td");
      equipaCell.className = "live-team-cell";
      const barraEquipa = document.createElement("span");
      barraEquipa.className = "live-team-bar";
      barraEquipa.setAttribute("aria-label", piloto.team || "Equipa");
      const corEquipa = String(piloto.teamColor || "").replace(/^#/, "");
      if (/^[0-9a-f]{6}$/i.test(corEquipa)) {
        barraEquipa.style.setProperty("--live-team-color", `#${corEquipa}`);
      }
      equipaCell.appendChild(barraEquipa);
      tr.appendChild(equipaCell);
      adicionarCelula(tr, piloto.code || "---", "live-code");
      adicionarCelula(tr, piloto.name || "Piloto", "live-driver");

      const composto = obterComposto(piloto.compound);
      const pneuCell = document.createElement("td");
      const badgePneu = document.createElement("span");
      badgePneu.className = `live-tyre-compound${composto.classe ? ` live-tyre-${composto.classe}` : ""}`;
      badgePneu.textContent = composto.label;
      pneuCell.appendChild(badgePneu);
      tr.appendChild(pneuCell);
      adicionarCelula(tr, piloto.gap, "live-gap");
      liveStandingsBody.appendChild(tr);
    });
  }

  function renderizarMensagensLive(feed) {
    const mensagens = Array.isArray(feed)
      ? [...feed]
        .sort((a, b) => Date.parse(a.Utc || a.Time || a.date || 0) - Date.parse(b.Utc || b.Time || b.date || 0))
        .slice(-15)
        .reverse()
      : [];
    liveControlMessages.replaceChildren();

    if (!mensagens.length) {
      const item = document.createElement("li");
      item.textContent = "Sem mensagens de Direção de Prova registadas na última sessão.";
      liveControlMessages.appendChild(item);
      return;
    }

    mensagens.forEach(mensagem => {
      const item = document.createElement("li");
      const detalhe = document.createElement("small");
      const hora = mensagem.Utc || mensagem.Time || mensagem.Date || mensagem.date;
      const dataValida = hora ? new Date(hora) : null;
      const horaFormatada = dataValida && !Number.isNaN(dataValida.getTime())
        ? dataValida.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })
        : "";
      const bandeira = mensagem.Flag || mensagem.flag || "";
      const categoria = mensagem.Category || mensagem.category || "";
      detalhe.textContent = [horaFormatada, bandeira, categoria].filter(Boolean).join(" · ") || "Direção de Prova";
      const texto = document.createElement("span");
      texto.textContent = mensagem.Message || mensagem.message || "Mensagem sem descrição.";
      const bandeiraNormalizada = String(bandeira).toUpperCase();
      if (bandeiraNormalizada.includes("RED")) item.classList.add("live-flag-red");
      else if (bandeiraNormalizada.includes("GREEN")) item.classList.add("live-flag-green");
      else if (bandeiraNormalizada.includes("BLUE")) item.classList.add("live-flag-blue");
      else if (bandeiraNormalizada.includes("YELLOW")) item.classList.add("live-flag-yellow");
      item.append(detalhe, texto);
      liveControlMessages.appendChild(item);
    });
  }

  function normalizarWorkerClassificacao(payload) {
    const linhas = obterLinhasTiming(payload);
    const drivers = payload?.drivers?.Drivers || payload?.drivers || {};
    if (!Object.keys(linhas).length || !Object.keys(drivers).length) return null;

    return Object.entries(linhas)
      .map(([numero, dados]) => {
        const piloto = drivers[numero] || {};
        const stint = obterStintsTiming(payload, numero);
        const posicao = dados.ShowPosition || dados.Position;
        const intervalo = valorFeed(dados.IntervalToPositionAhead);
        const gap = intervalo || valorFeed(dados.GapToLeader) || (String(posicao) === "1" ? "Líder" : "—");
        return {
          position: posicao,
          team: piloto.TeamName || piloto.teamName || "",
          teamColor: piloto.TeamColour || piloto.teamColour || "",
          code: piloto.Tla || piloto.tla || "",
          name: piloto.FullName || piloto.fullName || piloto.RacingNumber || numero,
          compound: stint?.Compound || stint?.compound || "",
          gap
        };
      })
      .filter(piloto => piloto.position != null)
      .sort((a, b) => (Number(a.position) || Infinity) - (Number(b.position) || Infinity));
  }

  function ultimosPorPiloto(registos) {
    const ordenados = [...(registos || [])].sort(
      (a, b) => Date.parse(a.date || a.date_start || 0) - Date.parse(b.date || b.date_start || 0)
    );
    const porPiloto = new Map();
    ordenados.forEach(registo => {
      if (registo.driver_number != null) porPiloto.set(String(registo.driver_number), registo);
    });
    return porPiloto;
  }

  function normalizarOpenF1Classificacao(dados) {
    const pilotos = new Map((dados.drivers || []).map(piloto => [String(piloto.driver_number), piloto]));
    const stints = new Map();
    (dados.stints || []).forEach(stint => {
      const chave = String(stint.driver_number);
      const atual = stints.get(chave);
      if (!atual || Number(stint.stint_number) >= Number(atual.stint_number)) stints.set(chave, stint);
    });
    const posicoes = ultimosPorPiloto(dados.positions);
    const voltas = ultimosPorPiloto(dados.laps);
    const numeros = new Set([...posicoes.keys(), ...pilotos.keys()]);

    return [...numeros].map(numero => {
      const piloto = pilotos.get(numero) || {};
      const posicao = posicoes.get(numero) || {};
      const volta = voltas.get(numero) || {};
      const stint = stints.get(numero) || {};
      const duracaoVolta = Number(volta.lap_duration);
      const tempoVolta = Number.isFinite(duracaoVolta) && duracaoVolta > 0
        ? `${Math.floor(duracaoVolta / 60)}:${(duracaoVolta % 60).toFixed(3).padStart(6, "0")}`
        : "—";
      return {
        position: posicao.position ?? "—",
        team: piloto.team_name || "",
        teamColor: piloto.team_colour || "",
        code: piloto.name_acronym || "",
        name: piloto.full_name || piloto.broadcast_name || `Piloto ${numero}`,
        compound: stint.compound || "",
        gap: tempoVolta
      };
    }).sort((a, b) => (Number(a.position) || Infinity) - (Number(b.position) || Infinity));
  }

  async function obterFallbackOpenF1() {
    const agora = Date.now();
    if (openF1FallbackCache && agora - openF1FallbackAttemptedAt < 60000) return openF1FallbackCache;
    if (!openF1FallbackCache && agora - openF1FallbackAttemptedAt < 60000) return null;
    openF1FallbackAttemptedAt = agora;

    const [positions, stints, drivers, laps, messages] = await Promise.all([
      pedirJsonOpenF1("/position?session_key=latest"),
      pedirJsonOpenF1("/stints?session_key=latest"),
      pedirJsonOpenF1("/drivers?session_key=latest"),
      pedirJsonOpenF1("/laps?session_key=latest"),
      pedirJsonOpenF1("/race_control?session_key=latest")
    ]);
    const dados = { positions, stints, drivers, laps, messages };
    const temDados = Object.values(dados).some(registos => Array.isArray(registos) && registos.length);
    if (temDados) openF1FallbackCache = dados;
    else console.warn("OpenF1 ainda não disponibilizou dados para a última sessão.");
    return openF1FallbackCache || dados;
  }

  function atualizarEstadoLiveTiming(tipo, detalhe) {
    liveSourceBadge.hidden = false;
    liveSourceBadge.className = `live-source-badge ${tipo === "live" ? "is-live" : tipo === "fallback" ? "is-fallback" : ""}`;
    liveSourceBadge.textContent = tipo === "live"
      ? "LIVE TELEMETRY"
      : tipo === "fallback"
        ? "ÚLTIMA SESSÃO CONCLUÍDA"
        : "A AGUARDAR DADOS";
    liveTimingStatus.textContent = detalhe;
  }

  async function atualizarLiveTiming() {
    if (liveTimingRequestAtiva) return;
    liveTimingRequestAtiva = true;
    try {
      let payload = null;
      try {
        const resposta = await fetch(WORKER_URL, { cache: "no-store" });
        if (!resposta.ok) throw new Error(`Worker respondeu com HTTP ${resposta.status}`);
        payload = await resposta.json();
        if (!payload || payload.ok !== true) throw new Error("Resposta inválida do Worker de live timing");
      } catch (erro) {
        console.error("Erro no Worker de live timing:", erro);
      }

      const classificacaoLive = payload ? normalizarWorkerClassificacao(payload) : null;
      if (classificacaoLive?.length) {
        renderizarClassificacao(classificacaoLive);
        const mensagens = payload.messages?.Messages || payload.messages?.messages || payload.messages;
        renderizarMensagensLive(mensagens);
        const hora = new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        atualizarEstadoLiveTiming("live", `Atualizado às ${hora} · próxima atualização em 15 s`);
        return;
      }

      const fallback = await obterFallbackOpenF1();
      const hora = new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const fallbackTemDados = fallback
        && Object.values(fallback).some(registos => Array.isArray(registos) && registos.length);
      if (fallbackTemDados) {
        renderizarClassificacao(normalizarOpenF1Classificacao(fallback));
        renderizarMensagensLive(fallback.messages);
        atualizarEstadoLiveTiming("fallback", `Dados OpenF1 · verificação às ${hora}`);
      } else {
        renderizarClassificacao([]);
        renderizarMensagensLive([]);
        atualizarEstadoLiveTiming("unavailable", "A aguardar dados OpenF1 · nova tentativa em 15 s");
      }
    } finally {
      liveTimingRequestAtiva = false;
    }
  }

  function obterTodasSessoes(races) {
    const lista = [];
    const tipos = [
      { chave: "FirstPractice", nome: "Treino Livre 1", duracaoMin: 60 },
      { chave: "SecondPractice", nome: "Treino Livre 2", duracaoMin: 60 },
      { chave: "ThirdPractice", nome: "Treino Livre 3", duracaoMin: 60 },
      { chave: "SprintQualifying", nome: "Qualificação Sprint", duracaoMin: 45 },
      { chave: "Sprint", nome: "Corrida Sprint", duracaoMin: 60 },
      { chave: "Qualifying", nome: "Qualificação", duracaoMin: 60 }
    ];

    races.forEach(race => {
      tipos.forEach(t => {
        if (race[t.chave] && race[t.chave].date && race[t.chave].time) {
          lista.push({
            race,
            nome: t.nome,
            inicio: new Date(`${race[t.chave].date}T${race[t.chave].time}`),
            duracaoMs: t.duracaoMin * 60 * 1000
          });
        }
      });

      if (race.date && race.time) {
        lista.push({
          race,
          nome: "Corrida",
          inicio: new Date(`${race.date}T${race.time}`),
          duracaoMs: 120 * 60 * 1000
        });
      }
    });

    return lista.sort((a, b) => a.inicio - b.inicio);
  }

  function iniciarRelogio(alvoData, emDireto) {
    function atualizar() {
      const agora = new Date();
      const diff = emDireto ? (agora - alvoData) : (alvoData - agora);

      if (diff <= 0 && !emDireto) {
        cronometro.textContent = "A COMEÇAR AGORA";
        return;
      }

      const totalSeg = Math.floor(Math.abs(diff) / 1000);
      const dias = Math.floor(totalSeg / 86400);
      const horas = Math.floor((totalSeg % 86400) / 3600);
      const mins = Math.floor((totalSeg % 3600) / 60);
      const segs = totalSeg % 60;

      const hStr = String(horas).padStart(2, "0");
      const mStr = String(mins).padStart(2, "0");
      const sStr = String(segs).padStart(2, "0");

      cronometro.textContent = dias > 0
        ? `${dias}d ${hStr}:${mStr}:${sStr}`
        : `${hStr}:${mStr}:${sStr}`;
    }

    atualizar();
    setInterval(atualizar, 1000);
  }

  function normalizarTexto(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function sessaoCorrespondeCircuito(sessao, circuito) {
    const alvo = normalizarTexto(
      `${sessao.circuit_short_name || ""} ${sessao.location || ""} ${sessao.country_name || ""}`
    );
    const info = INFO_CIRCUITOS[circuito.circuitId];
    if (info && info.termos.some(t => alvo.includes(t))) return true;

    const local = normalizarTexto(circuito.Location?.locality);
    return Boolean(local && alvo.includes(local));
  }

  async function pedirJsonOpenF1(caminho) {
    try {
      const agora = Date.now();
      const inicioPedido = Math.max(agora, openF1NextRequestAt);
      openF1NextRequestAt = inicioPedido + 450;
      const espera = inicioPedido - agora;
      if (espera > 0) await new Promise(resolve => setTimeout(resolve, espera));

      const resp = await fetch(`${URL_OPENF1_BASE}${caminho}`);
      if (!resp.ok) return null;
      const dados = await resp.json();
      return Array.isArray(dados) ? dados : null;
    } catch {
      return null;
    }
  }

  async function obterSessoesCandidatasOpenF1(circuito, temporada) {
    const agoraMs = Date.now();
    const candidatos = [];
    const vistos = new Set();

    const adicionar = lista => {
      if (!Array.isArray(lista)) return;
      lista.forEach(s => {
        if (!s || !s.session_key || vistos.has(s.session_key)) return;
        if (s.date_start && Date.parse(s.date_start) > agoraMs) return;
        vistos.add(s.session_key);
        candidatos.push(s);
      });
    };

    const latest = await pedirJsonOpenF1("/sessions?session_key=latest");
    const ultima = latest?.[0];
    if (ultima && sessaoCorrespondeCircuito(ultima, circuito)) {
      adicionar([ultima]);
    }

    const anoAtual = Number(temporada) || new Date().getFullYear();
    for (const ano of [anoAtual, anoAtual - 1]) {
      const sessoesAno = await pedirJsonOpenF1(`/sessions?year=${ano}`);
      if (!sessoesAno) continue;
      const correspondentes = sessoesAno
        .filter(s => sessaoCorrespondeCircuito(s, circuito) && (!s.date_start || Date.parse(s.date_start) <= agoraMs))
        .sort((a, b) => Date.parse(b.date_start || 0) - Date.parse(a.date_start || 0));
      adicionar(correspondentes);
      if (candidatos.length > 0) break;
    }

    return candidatos;
  }

  async function obterCoordenadasSessaoOpenF1(sessao) {
    const sessionKey = sessao.session_key;

    // Tenta primeiro a volta 2 de qualquer piloto (pedido leve e volta lançada limpa)
    const voltas2 = await pedirJsonOpenF1(`/laps?session_key=${sessionKey}&lap_number=2`);
    let voltaEscolhida = (voltas2 || [])
      .filter(v => v.date_start && Number(v.lap_duration) > 40 && !v.is_pit_out_lap)
      .sort((a, b) => a.lap_duration - b.lap_duration)[0];

    let driverFallback = null;
    if (!voltaEscolhida) {
      const pilotos = await pedirJsonOpenF1(`/drivers?session_key=${sessionKey}`);
      for (const p of (pilotos || []).slice(0, 5)) {
        if (!driverFallback) driverFallback = p.driver_number;
        const voltasPiloto = await pedirJsonOpenF1(
          `/laps?session_key=${sessionKey}&driver_number=${p.driver_number}`
        );
        const valida = (voltasPiloto || [])
          .filter(v => v.date_start && Number(v.lap_duration) > 40 && !v.is_pit_out_lap)
          .sort((a, b) => a.lap_duration - b.lap_duration)[0];
        if (valida) {
          voltaEscolhida = valida;
          break;
        }
      }
    }

    let caminhoLoc = null;
    if (voltaEscolhida) {
      const inicioMs = Date.parse(voltaEscolhida.date_start);
      const fimMs = inicioMs + Number(voltaEscolhida.lap_duration) * 1000;
      if (Number.isFinite(inicioMs) && Number.isFinite(fimMs)) {
        const dIni = encodeURIComponent(new Date(inicioMs).toISOString());
        const dFim = encodeURIComponent(new Date(fimMs).toISOString());
        caminhoLoc = `/location?session_key=${sessionKey}&driver_number=${voltaEscolhida.driver_number}&date%3E=${dIni}&date%3C=${dFim}`;
      }
    } else if (driverFallback && sessao.date_start) {
      const inicioMs = Date.parse(sessao.date_start);
      const fimMs = inicioMs + 3 * 60 * 1000;
      if (Number.isFinite(inicioMs) && Number.isFinite(fimMs)) {
        const dIni = encodeURIComponent(new Date(inicioMs).toISOString());
        const dFim = encodeURIComponent(new Date(fimMs).toISOString());
        caminhoLoc = `/location?session_key=${sessionKey}&driver_number=${driverFallback}&date%3E=${dIni}&date%3C=${dFim}`;
      }
    }

    if (!caminhoLoc) return null;
    const pontosBrutos = await pedirJsonOpenF1(caminhoLoc);
    if (!pontosBrutos) return null;

    const pontosValidos = pontosBrutos
      .filter(p => Number.isFinite(p.x) && Number.isFinite(p.y) && (p.x !== 0 || p.y !== 0));

    if (pontosValidos.length < 20) return null;

    let divisoesSetores = null;
    if (voltaEscolhida) {
      const s1 = Number(voltaEscolhida.duration_sector_1);
      const s2 = Number(voltaEscolhida.duration_sector_2);
      const s3 = Number(voltaEscolhida.duration_sector_3);
      const inicioMs = Date.parse(voltaEscolhida.date_start);
      if (s1 > 0 && s2 > 0 && s3 > 0 && Number.isFinite(inicioMs)) {
        const fimS1Ms = inicioMs + s1 * 1000;
        const fimS2Ms = fimS1Ms + s2 * 1000;
        const idx1 = pontosValidos.findIndex(p => Date.parse(p.date) >= fimS1Ms);
        const idx2 = pontosValidos.findIndex(p => Date.parse(p.date) >= fimS2Ms);
        if (idx1 > 0 && idx2 > idx1 && idx2 < pontosValidos.length - 1) {
          divisoesSetores = [idx1, idx2];
        }
      }
    }

    return {
      coords: pontosValidos.map(p => [p.x, p.y]),
      divisoesSetores
    };
  }

  function calcularDivisoesPorDistancia(pontos) {
    const acum = [0];
    for (let i = 1; i < pontos.length; i++) {
      const d = Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1]);
      acum.push(acum[i - 1] + d);
    }
    const total = acum.at(-1) || 1;
    const idx1 = Math.max(1, acum.findIndex(d => d >= total / 3));
    const idx2 = Math.max(idx1 + 1, acum.findIndex(d => d >= (2 * total) / 3));
    return [
      Math.min(idx1, pontos.length - 3),
      Math.min(idx2, pontos.length - 2)
    ];
  }

  function reamostrarCircuito(pontos, passoAlvo) {
    const fechados = [...pontos, pontos[0]];
    const resultado = [fechados[0]];
    let acumulado = 0;

    for (let i = 1; i < fechados.length; i++) {
      let [x0, y0] = fechados[i - 1];
      const [x1, y1] = fechados[i];
      let seg = Math.hypot(x1 - x0, y1 - y0);
      while (acumulado + seg >= passoAlvo && seg > 0) {
        const falta = passoAlvo - acumulado;
        const t = falta / seg;
        const nx = x0 + (x1 - x0) * t;
        const ny = y0 + (y1 - y0) * t;
        resultado.push([nx, ny]);
        x0 = nx;
        y0 = ny;
        seg -= falta;
        acumulado = 0;
      }
      acumulado += seg;
    }
    return resultado;
  }

  function detetarCurvas(pontos, largura, altura) {
    if (!Array.isArray(pontos) || pontos.length < 15) return [];

    let compTotal = 0;
    for (let i = 1; i < pontos.length; i++) {
      compTotal += Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1]);
    }
    const passo = Math.min(Math.max(compTotal / 150, 6), 12);
    const amostra = reamostrarCircuito(pontos, passo);
    const n = amostra.length;
    if (n < 12) return [];

    // Suavização leve para reduzir ruído de telemetria GPS
    const suaves = amostra.map((_, i) => {
      const pAnt = amostra[(i - 1 + n) % n];
      const pCur = amostra[i];
      const pSeg = amostra[(i + 1) % n];
      return [
        pAnt[0] * 0.25 + pCur[0] * 0.5 + pSeg[0] * 0.25,
        pAnt[1] * 0.25 + pCur[1] * 0.5 + pSeg[1] * 0.25
      ];
    });

    const k = 2;
    const angulos = suaves.map((_, i) => {
      const pAnt = suaves[(i - k + n) % n];
      const pCur = suaves[i];
      const pSeg = suaves[(i + k) % n];
      const v1x = pCur[0] - pAnt[0];
      const v1y = pCur[1] - pAnt[1];
      const v2x = pSeg[0] - pCur[0];
      const v2y = pSeg[1] - pCur[1];
      const dot = v1x * v2x + v1y * v2y;
      const cross = v1x * v2y - v1y * v2x;
      return Math.atan2(cross, dot) * (180 / Math.PI);
    });

    const picos = [];
    for (let i = 0; i < n; i++) {
      const mag = Math.abs(angulos[i]);
      if (mag < 20) continue;

      let ehMaximo = true;
      for (let off = -k; off <= k; off++) {
        if (off === 0) continue;
        if (Math.abs(angulos[(i + off + n) % n]) > mag) {
          ehMaximo = false;
          break;
        }
      }
      if (!ehMaximo) continue;

      const dir = Math.sign(angulos[i]);
      const p = suaves[i];
      const anterior = picos.at(-1);
      if (anterior) {
        const dist = Math.hypot(p[0] - anterior.x, p[1] - anterior.y);
        const distMin = anterior.dir === dir ? 30 : 18;
        if (dist < distMin) {
          if (mag > anterior.mag) {
            picos[picos.length - 1] = { idx: i, x: p[0], y: p[1], mag, dir };
          }
          continue;
        }
      }
      picos.push({ idx: i, x: p[0], y: p[1], mag, dir });
    }

    // Verifica proximidade entre a última e a primeira curva (fecho da volta)
    if (picos.length > 1) {
      const primeira = picos[0];
      const ultima = picos.at(-1);
      const distFecho = Math.hypot(primeira.x - ultima.x, primeira.y - ultima.y);
      const distMin = primeira.dir === ultima.dir ? 30 : 18;
      if (distFecho < distMin) {
        if (ultima.mag > primeira.mag) picos[0] = ultima;
        picos.pop();
      }
    }

    // Posiciona o marcador ligeiramente para o exterior da curva
    return picos.map((pico, num) => {
      const pAnt = suaves[(pico.idx - k + n) % n];
      const pSeg = suaves[(pico.idx + k) % n];
      const v1x = pico.x - pAnt[0];
      const v1y = pico.y - pAnt[1];
      const v2x = pSeg[0] - pico.x;
      const v2y = pSeg[1] - pico.y;
      const l1 = Math.hypot(v1x, v1y) || 1;
      const l2 = Math.hypot(v2x, v2y) || 1;
      // Vetor para fora do vértice (oposto à curvatura interior)
      let ox = (v1x / l1) - (v2x / l2);
      let oy = (v1y / l1) - (v2y / l2);
      const ol = Math.hypot(ox, oy);
      if (ol > 0.001) {
        ox /= ol;
        oy /= ol;
      } else {
        ox = 0;
        oy = -1;
      }
      const lx = Math.min(Math.max(pico.x + ox * 19, 20), largura - 20);
      const ly = Math.min(Math.max(pico.y + oy * 19, 20), altura - 20);
      return { numero: num + 1, x: lx, y: ly };
    });
  }

  function construirPath(pontos, fechar = false) {
    if (!pontos.length) return "";
    const cmds = pontos.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
    return fechar ? `${cmds} Z` : cmds;
  }

  function aplicarTransformMapa(animar = false) {
    const svgEl = document.getElementById("svg-circuito");
    if (!svgEl) return;
    svgEl.style.transition = animar ? "transform 0.18s ease" : "none";
    svgEl.style.transform = `translate(${panX.toFixed(1)}px, ${panY.toFixed(1)}px) scale(${zoomAtual.toFixed(3)})`;
  }

  function configurarPanZoom() {
    document.getElementById("zoom-in").onclick = () => {
      zoomAtual = Math.min(zoomAtual + 0.3, 5);
      aplicarTransformMapa(true);
    };
    document.getElementById("zoom-out").onclick = () => {
      zoomAtual = Math.max(zoomAtual - 0.3, 0.7);
      aplicarTransformMapa(true);
    };
    document.getElementById("zoom-reset").onclick = () => {
      zoomAtual = 1;
      panX = 0;
      panY = 0;
      aplicarTransformMapa(true);
    };

    if (panZoomLigado) return;
    panZoomLigado = true;

    let arrastando = false;
    let inicioX = 0;
    let inicioY = 0;

    mapaPista.addEventListener("pointerdown", e => {
      if (e.button !== 0 || !document.getElementById("svg-circuito")) return;
      arrastando = true;
      inicioX = e.clientX - panX;
      inicioY = e.clientY - panY;
      mapaPista.classList.add("arrastando");
      try { mapaPista.setPointerCapture(e.pointerId); } catch {}
    });

    mapaPista.addEventListener("pointermove", e => {
      if (!arrastando) return;
      panX = e.clientX - inicioX;
      panY = e.clientY - inicioY;
      aplicarTransformMapa(false);
    });

    const terminarArrasto = () => {
      if (!arrastando) return;
      arrastando = false;
      mapaPista.classList.remove("arrastando");
    };
    mapaPista.addEventListener("pointerup", terminarArrasto);
    mapaPista.addEventListener("pointercancel", terminarArrasto);

    mapaPista.addEventListener("wheel", e => {
      if (!document.getElementById("svg-circuito")) return;
      e.preventDefault();
      const fator = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const novoZoom = Math.min(Math.max(zoomAtual * fator, 0.7), 5);
      if (novoZoom === zoomAtual) return;

      const rect = mapaPista.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);
      const razao = novoZoom / zoomAtual;

      panX = cx - (cx - panX) * razao;
      panY = cy - (cy - panY) * razao;
      zoomAtual = novoZoom;
      aplicarTransformMapa(false);
    }, { passive: false });
  }

  function desenharSvgCircuito(coords, numCurvas, divisoesSetores) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    coords.forEach(([cx, cy]) => {
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
    });

    const largura = 800;
    const altura = 500;
    const margem = 50;
    const escalaX = (largura - margem * 2) / (maxX - minX || 1);
    const escalaY = (altura - margem * 2) / (maxY - minY || 1);
    const escala = Math.min(escalaX, escalaY);

    const offsetX = (largura - (maxX - minX) * escala) / 2;
    const offsetY = (altura - (maxY - minY) * escala) / 2;

    const pontos = coords.map(([cx, cy]) => [
      offsetX + (cx - minX) * escala,
      altura - (offsetY + (cy - minY) * escala)
    ]);

    const [idx1, idx2] = divisoesSetores || calcularDivisoesPorDistancia(pontos);
    const pathBase = construirPath(pontos, true);
    const pathS1 = construirPath(pontos.slice(0, idx1 + 1));
    const pathS2 = construirPath(pontos.slice(idx1, idx2 + 1));
    const pathS3 = construirPath([...pontos.slice(idx2), pontos[0]]);

    const curvasDetetadas = detetarCurvas(pontos, largura, altura);
    const marcadoresCurvas = curvasDetetadas.map(c => `
      <g class="curva-marcador">
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="10" fill="#14181D" stroke="#F2F4F6" stroke-width="1.5"/>
        <text x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" fill="#F2F4F6" font-size="10" font-weight="800" text-anchor="middle" dominant-baseline="central">${c.numero}</text>
      </g>
    `).join("");

    const meta = pontos[0];
    zoomAtual = 1;
    panX = 0;
    panY = 0;

    mapaPista.innerHTML = `
      <svg id="svg-circuito" viewBox="0 0 ${largura} ${altura}" preserveAspectRatio="xMidYMid meet">
        <path d="${pathBase}" fill="none" stroke="#262E36" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${pathS1}" fill="none" stroke="#E10600" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${pathS2}" fill="none" stroke="#2D9CDB" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${pathS3}" fill="none" stroke="#FACC15" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${meta[0].toFixed(1)}" cy="${meta[1].toFixed(1)}" r="10" fill="#E10600" stroke="#FFFFFF" stroke-width="3"/>
        ${marcadoresCurvas}
      </svg>
    `;

    const curvasFinais = numCurvas ?? (curvasDetetadas.length || null);
    infoCurvas.textContent = curvasFinais ? `${curvasFinais} curvas` : "-- curvas";

    configurarPanZoom();
    aplicarTransformMapa(false);
  }

  async function carregarMapaCircuito(circuito, temporada) {
    const circuitId = circuito.circuitId;
    const info = INFO_CIRCUITOS[circuitId];
    let resultado = null;
    let curvas = info?.curvas ?? null;

    try {
      const sessoes = await obterSessoesCandidatasOpenF1(circuito, temporada);
      for (const sessao of sessoes.slice(0, 3)) {
        resultado = await obterCoordenadasSessaoOpenF1(sessao);
        if (resultado) break;
      }

      if (!resultado && MAPA_CIRCUITOS[circuitId]) {
        const resp = await fetch(`${URL_MAPAS}${MAPA_CIRCUITOS[circuitId]}.geojson`);
        if (resp.ok) {
          const geojson = await resp.json();
          const feature = geojson.features?.at(0);
          if (feature?.geometry?.coordinates?.length) {
            resultado = { coords: feature.geometry.coordinates, divisoesSetores: null };
            curvas = curvas ?? feature.properties?.turns ?? null;
          }
        }
      }

      if (!resultado?.coords) throw new Error("Coordenadas indisponíveis para este circuito");
      desenharSvgCircuito(resultado.coords, curvas, resultado.divisoesSetores);
    } catch (e) {
      console.error("Erro mapa:", e);
      mapaPista.innerHTML = `<span style="color: var(--muted);">Não foi possível desenhar o traçado da pista.</span>`;
    }
  }

  async function carregarMeteorologia(lat, long) {
    try {
      const url = `${URL_METEO}?latitude=${lat}&longitude=${long}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m`;
      const resp = await fetch(url);
      if (!resp.ok) return;
      const data = await resp.json();
      if (data.current) {
        tempAr.textContent = `${data.current.temperature_2m} °C`;
        chuva.textContent = `${data.current.precipitation} mm`;
        humidade.textContent = `${data.current.relative_humidity_2m} %`;
        vento.textContent = `${data.current.wind_speed_10m} km/h`;
      }
    } catch (e) {
      console.error("Erro meteorologia:", e);
    }
  }

  async function carregarDadosOpenF1(localizacao) {
    let meteoCarregada = false;
    try {
      const [weatherArr, controlArr] = await Promise.all([
        pedirJsonOpenF1("/weather?session_key=latest"),
        pedirJsonOpenF1("/race_control?session_key=latest")
      ]);

      if (Array.isArray(weatherArr) && weatherArr.length > 0) {
        const validos = weatherArr.filter(w => w.track_temperature != null || w.air_temperature != null);
        const ultimo = validos.at(-1) || weatherArr.at(-1);
        if (ultimo) {
          if (ultimo.air_temperature != null) tempAr.textContent = `${ultimo.air_temperature} °C`;
          if (ultimo.track_temperature != null) tempPista.textContent = `${ultimo.track_temperature} °C`;
          if (ultimo.rainfall != null) chuva.textContent = Number(ultimo.rainfall) > 0 ? "Com chuva" : "Sem chuva";
          if (ultimo.humidity != null) humidade.textContent = `${ultimo.humidity} %`;
          if (ultimo.wind_speed != null) vento.textContent = `${(Number(ultimo.wind_speed) * 3.6).toFixed(1)} km/h`;
          meteoCarregada = true;
        }
      }

      if (Array.isArray(controlArr) && controlArr.length > 0) {
        const ultimas5 = controlArr.slice(-5).reverse();
        listaDirecao.innerHTML = ultimas5.map(msg => {
          const hora = new Date(msg.date).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
          const bandeira = msg.flag ? ` [${msg.flag}]` : "";
          return `<li><small>${hora}${bandeira}</small>${msg.message}</li>`;
        }).join(" ");

        const destaques = controlArr
          .filter(m => m.flag === "RED" || m.category === "SafetyCar" || (m.message && m.message.includes("INCIDENT")))
          .slice(-4)
          .reverse();

        if (destaques.length > 0) {
          listaResumo.innerHTML = destaques.map(d => {
            const hora = new Date(d.date).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
            return `<li><small>${hora} — ${d.category}</small>${d.message}</li>`;
          }).join("");
        } else {
          listaResumo.innerHTML = `<li>Sem bandeiras vermelhas ou Safety Car registados na última sessão.</li>`;
        }
      }
    } catch (e) {
      console.error("Erro OpenF1:", e);
    }

    if (!meteoCarregada && localizacao?.lat && localizacao?.long) {
      await carregarMeteorologia(localizacao.lat, localizacao.long);
    }
  }

  async function iniciarLive() {
    try {
      const resp = await fetch(URL_CALENDARIO);
      const data = await resp.json();
      const races = data.MRData.RaceTable.Races || [];
      const sessoes = obterTodasSessoes(races);
      const agora = new Date();

      let escolhida = sessoes.find(s => agora >= s.inicio && agora <= new Date(s.inicio.getTime() + s.duracaoMs + 15 * 60000));
      let emDireto = Boolean(escolhida);

      if (!escolhida) {
        escolhida = sessoes.find(s => s.inicio > agora) || sessoes.at(-1);
      }

      const circuito = escolhida.race.Circuit;
      nomeGP.textContent = escolhida.race.raceName;
      nomeCircuito.textContent = circuito.circuitName;
      localidade.textContent = circuito.Location.locality + ", " + circuito.Location.country;
      if (emDireto) {
        badgeEstado.textContent = "EM DIRETO";
        badgeEstado.classList.add("em-direto");
        nomeSessao.textContent = "A decorrendo agora: " + escolhida.nome;
        iniciarRelogio(escolhida.inicio, true);
      } else {
        badgeEstado.textContent = "PRÓXIMA SESSÃO";
        badgeEstado.classList.remove("em-direto");
        const dataFormatada = escolhida.inicio.toLocaleString("pt-PT", {
          weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
        });
        nomeSessao.textContent = escolhida.nome + " • Início: " + dataFormatada;
        iniciarRelogio(escolhida.inicio, false);
      }
      carregarMapaCircuito(circuito, escolhida.race.season);
      carregarDadosOpenF1(circuito.Location);
    } catch (erro) {
      console.error(erro);
      nomeGP.textContent = "Erro ao carregar dados: " + erro.message;
    }
  }

  iniciarLive();
  atualizarLiveTiming();
  setInterval(atualizarLiveTiming, 15000);
});