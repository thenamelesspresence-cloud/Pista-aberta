document.addEventListener("DOMContentLoaded", function () {
  const URL_CALENDARIO = "https://api.jolpi.ca/ergast/f1/current.json";
  const URL_METEO = "https://api.open-meteo.com/v1/forecast";
  const URL_MAPAS = "https://raw.githubusercontent.com/bacinger/f1-circuits/master/circuits/";
  const WORKER_URL = "https://f1-live.thenamelesspresence.workers.dev";
  const F1_LIVE_URL = `${WORKER_URL}/f1-live`;
  const F1_RACES_URL = `${WORKER_URL}/f1-races`;
  const OPENF1_WORKER_BASE = `${WORKER_URL}/v1`;
  const LOCATION_WINDOW_MS = 5 * 60 * 1000;
  const LOCATION_WINDOW_STEP_MS = LOCATION_WINDOW_MS;
  const MAX_LOCATION_GAP_MS = 15000;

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
    yas_marina: "ae-2009",
    madring: "es-2026"
  };

  const badgeEstado = document.getElementById("badge-estado");
  const nomeGP = document.getElementById("nome-gp");
  const nomeSessao = document.getElementById("nome-sessao");
  const cronometro = document.getElementById("cronometro");
  const mapaPista = document.getElementById("mapa-pista");
  const mapaBox = document.getElementById("mapa-box");
  const infoCurvas = document.getElementById("info-curvas");
  const mapEventBanner = document.getElementById("map-event-banner");
  const redFlagBanner = document.getElementById("red-flag-banner");
  const redFlagResume = document.getElementById("red-flag-resume");
  const trackStatusBanner = document.getElementById("track-status-banner");
  const trackStatusTitle = document.getElementById("track-status-title");
  const trackStatusLocalized = document.getElementById("track-status-localized");
  const trackStatusSource = document.getElementById("track-status-source");
  const tempAr = document.getElementById("temp-ar");
  const tempArBar = document.getElementById("temp-ar-bar");
  const tempArDot = document.getElementById("temp-ar-dot");
  const tempPista = document.getElementById("temp-pista");
  const tempPistaBar = document.getElementById("temp-pista-bar");
  const tempPistaDot = document.getElementById("temp-pista-dot");
  const chuva = document.getElementById("chuva");
  const weatherRain = document.getElementById("weather-rain");
  const rainConditionLabel = document.getElementById("rain-condition-label");
  const humidade = document.getElementById("humidade");
  const humidadeBar = document.getElementById("humidade-bar");
  const vento = document.getElementById("vento");
  const windDirectionIcon = document.getElementById("wind-direction-icon");
  const windDirectionCaption = document.getElementById("wind-direction-caption");
  const localidade = document.getElementById("localidade");
  const nomeCircuito = document.getElementById("nome-circuito");
  const liveStandingsBody = document.getElementById("live-standings-body");
  const liveControlMessages = document.getElementById("live-control-messages");
  const liveTimingStatus = document.getElementById("live-timing-status");
  const liveSourceBadge = document.getElementById("live-source-badge");
  const driverTrackerPresets = document.getElementById("driver-tracker-presets");
  const driverTrackerList = document.getElementById("driver-tracker-list");
  const driverTrackerStatus = document.getElementById("driver-tracker-status");
  const teamRadioDriverFilter = document.getElementById("team-radio-driver-filter");
  const teamRadioList = document.getElementById("team-radio-list");
  const teamRadioStatus = document.getElementById("team-radio-status");
  const teamRadioAudio = document.getElementById("team-radio-audio");
  const raceDrawer = document.getElementById("race-drawer");
  const raceDrawerBackdrop = document.getElementById("race-drawer-backdrop");
  const raceDrawerToggle = document.getElementById("race-drawer-toggle");
  const raceDrawerClose = document.getElementById("race-drawer-close");
  const raceYearTabs = document.getElementById("race-year-tabs");
  const raceList = document.getElementById("race-list");
  const replayPlay = document.getElementById("replay-play");
  const replaySeek = document.getElementById("replay-seek");
  const replayClock = document.getElementById("replay-clock");
  const replayCurrentLap = document.getElementById("replay-current-lap");
  const mapCacheStatus = document.getElementById("map-cache-status");
  const mapCacheStatusText = document.getElementById("map-cache-status-text");
  const clearCacheBtn = document.getElementById("clear-openf1-cache");
  const toggle3DViewBtn = document.getElementById("toggle-3d-view");
  const toggleColorModeBtn = document.getElementById("toggle-color-mode");
  const toggleTelemetryCardsBtn = document.getElementById("toggle-telemetry-cards");
  const mapCalibrateToggle = document.getElementById("map-calibrate-toggle");
  const mapCalibratePanel = document.getElementById("map-calibrate-panel");
  const calibOffsetLat = document.getElementById("calib-offset-lat");
  const calibOffsetLon = document.getElementById("calib-offset-lon");
  const calibRotation = document.getElementById("calib-rotation");
  const calibScale = document.getElementById("calib-scale");
  const calibResetBtn = document.getElementById("calib-reset");
  const calibLatVal = document.getElementById("calib-lat-val");
  const calibLonVal = document.getElementById("calib-lon-val");
  const calibRotVal = document.getElementById("calib-rot-val");
  const calibScaleVal = document.getElementById("calib-scale-val");

  let sessaoEmDireto = false;
  let liveTimingRequestAtiva = false;
  let meteoLiveRecebida = false;
  let openF1FallbackCache = null;
  let openF1FallbackAttemptedAt = 0;
  let openF1NextRequestAt = 0;
  let trackerDrivers = [];
  let trackerMode = "top5";
  let selectedTrackerDrivers = new Set();
  let trackerSource = null;
  let trackerWorkerPositions = {};
  let raceControlState = "green";
  let sectorFlagStates = {};
  let redFlagResumeTime = null;
  let openF1FallbackAllowed = false;
  let openF1Unauthorized = false;
  let selectedRaceKey = "";
  let replayData = null;
  let replayTimeMs = 0;
  let replayStartMs = 0;
  let replayEndMs = 0;
  let replayLastFrameAt = 0;
  let replaySpeed = 1;
  let replayPlaying = false;
  let replayFrame = 0;
  let replayLastPanelSecond = -1;
  let locationGeneration = 0;
  const raceListCache = new Map();
  const raceListRequests = new Map();
  const replayRaceCache = new Map();
  const replayRaceRequests = new Map();
  const locationRaceCache = new Map();
  const circuitGeojsonCache = new Map();
  const circuitGeojsonRequests = new Map();
  let locationWindows = new Map();
  let carDataWindows = new Map();
  let locationWindowCoverage = new Map();
  let locationWindowShort = new Set();
  let locationWindowFailures = new Map();
  let mapControlsConfigured = false;
  let locationRequestTimer = null;
  let locationRequestController = null;
  let locationRequestInFlight = null;
  let locationRequestKey = "";
  let locationRequestTargetKey = "";
  let openF1LocationFetchQueue = Promise.resolve();
  let locationBoundsGps = null;
  let raceListGeneration = 0;
  let focusedTrackerDriver = "";
  let trackerPositionsAreSvg = false;
  let raceListYear = new Date().getFullYear();
  const radioDriverProfileFallbacks = {
    "41": {
      code: "LIN",
      headshot: "https://media.formula1.com/image/upload/c_fill,w_720/q_auto/v1740000001/common/f1/2026/racingbulls/arvlin01/2026racingbullsarvlin01right.webp"
    },
    "51": {
      code: "CAM",
      headshot: "https://media.formula1.com/image/upload/c_fill,w_720/q_auto/v1740000001/common/f1/2026/haas/rafcam01/2026haasrafcam01right.webp"
    }
  };
  let radioItems = [];
  let radioWorkerDrivers = {};
  let radioOpenF1Drivers = [];
  let radioItemsSignature = "";
  let radioFallbackCache = null;
  let radioFallbackAttemptedAt = 0;
  let radioDataSource = "";
  let radioDriversCache = null;
  let radioDriversCacheKey = "";
  let radioDriversCacheAt = 0;
  let radioAudioTrackKey = "";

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
    const lista = Array.isArray(stints) ? stints : Object.values(stints);
    return lista.length ? lista[lista.length - 1] : null;
  }

  function obterComposto(compound) {
    const valor = String(compound || "").toUpperCase();
    if (valor.includes("SOFT") || valor === "S") return { label: "Soft", classe: "soft" };
    if (valor.includes("MEDIUM") || valor === "M") return { label: "Medium", classe: "medium" };
    if (valor.includes("HARD") || valor === "H") return { label: "Hard", classe: "hard" };
    if (valor.includes("INTER")) return { label: "Inter", classe: "inter" };
    if (valor.includes("WET")) return { label: "Wet", classe: "wet" };
    return { label: valor || "-", classe: "" };
  }

  function adicionarCelula(linha, valor, classe) {
    const celula = document.createElement("td");
    if (classe) celula.className = classe;
    celula.textContent = String(valor ?? "—");
    linha.appendChild(celula);
    return celula;
  }

  function segundosDiferenca(valor) {
    const texto = String(valorFeed(valor) ?? "").trim();
    if (!texto || texto === "—" || /LAPS?|VOLTA|(?:^|\s)\d+\s*L\b/i.test(texto)) return null;
    const correspondencia = texto.match(/^[+]?\s*(\d+(?:[.,]\d+)?)\s*s?$/i);
    if (!correspondencia) return null;
    const segundos = Number(correspondencia[1].replace(",", "."));
    return Number.isFinite(segundos) ? segundos : null;
  }

  function formatarDiferenca(valor) {
    const texto = String(valorFeed(valor) ?? "").trim();
    if (!texto || texto === "—") return null;

    if (/LAPS?|VOLTA|(?:^|\s)\d+\s*L\b/i.test(texto)) {
      const voltas = Math.max(1, Number(texto.match(/\d+/)?.[0]) || 1);
      return `+${voltas} ${voltas === 1 ? "VOLTA" : "VOLTAS"}`;
    }

    const segundos = segundosDiferenca(texto);
    return Number.isFinite(segundos) ? `+${segundos.toFixed(3)}s` : null;
  }

  function obterDiferencaParaLider(piloto, classificados) {
    const lider = classificados.find(item => Number(item.position) === 1);
    if (!lider) return "—";
    if (piloto === lider) return "LÍDER";

    const diferencaDireta = formatarDiferenca(piloto.gapToLeader);
    if (diferencaDireta) return diferencaDireta;

    const voltaLider = numeroDisponivel(lider?.lapNumber);
    const voltaPiloto = numeroDisponivel(piloto.lapNumber);
    if (voltaLider != null && voltaPiloto != null && voltaLider > voltaPiloto) {
      const voltas = voltaLider - voltaPiloto;
      return `+${voltas} ${voltas === 1 ? "VOLTA" : "VOLTAS"}`;
    }

    if (voltaLider != null && voltaLider === voltaPiloto) {
      const inicioLider = Date.parse(lider.lapDateStart);
      const inicioPiloto = Date.parse(piloto.lapDateStart);
      const duracaoLider = numeroDisponivel(lider.lapDuration);
      const duracaoPiloto = numeroDisponivel(piloto.lapDuration);
      if ([inicioLider, inicioPiloto, duracaoLider, duracaoPiloto].every(Number.isFinite)) {
        const fimLider = inicioLider + duracaoLider * 1000;
        const fimPiloto = inicioPiloto + duracaoPiloto * 1000;
        return `+${(Math.abs(fimPiloto - fimLider) / 1000).toFixed(3)}s`;
      }
    }

    const indicePiloto = classificados.indexOf(piloto);
    if (indicePiloto > 0) {
      let totalSegundos = 0;
      for (let indice = 1; indice <= indicePiloto; indice += 1) {
        const segundos = segundosDiferenca(classificados[indice].intervalToAhead);
        if (segundos == null) return "—";
        totalSegundos += segundos;
      }
      return `+${totalSegundos.toFixed(3)}s`;
    }

    return "—";
  }

  function renderizarClassificacao(classificados) {
    if (!classificados.length) {
      liveStandingsBody.replaceChildren();
      const linhaVazia = document.createElement("tr");
      const celula = document.createElement("td");
      celula.className = "live-empty";
      celula.colSpan = 7;
      celula.textContent = "A aguardar a classificação da última sessão disponível.";
      linhaVazia.appendChild(celula);
      liveStandingsBody.appendChild(linhaVazia);
      return;
    }

    liveStandingsBody.replaceChildren();
    classificados.forEach(piloto => {
      const tr = document.createElement("tr");
      const posicao = Number(piloto.position);
      if (posicao >= 1 && posicao <= 3) tr.classList.add("live-podium-row", `live-podium-${posicao}`);
      const celulaPosicao = adicionarCelula(tr, piloto.position, "live-position");
      if (posicao >= 1 && posicao <= 3) celulaPosicao.classList.add(`live-podium-place-${posicao}`);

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
      const pilotoCell = document.createElement("td");
      pilotoCell.className = "live-driver";
      const focoPiloto = document.createElement("button");
      focoPiloto.type = "button";
      focoPiloto.className = "live-driver-focus";
      focoPiloto.dataset.focusDriver = String(piloto.number);
      focoPiloto.textContent = piloto.name || "Piloto";
      focoPiloto.setAttribute("aria-label", `Destacar ${piloto.name || piloto.code || "piloto"} no mapa`);
      focoPiloto.setAttribute("aria-pressed", String(String(piloto.number) === focusedTrackerDriver));
      if (String(piloto.number) === focusedTrackerDriver) focoPiloto.classList.add("is-focused");
      pilotoCell.appendChild(focoPiloto);
      tr.appendChild(pilotoCell);

      const composto = obterComposto(piloto.compound);
      const pneuCell = document.createElement("td");
      pneuCell.className = "live-tyre-cell";
      const infoPneu = document.createElement("span");
      infoPneu.className = "live-tyre-info";
      const badgePneu = document.createElement("span");
      badgePneu.className = `live-tyre-compound${composto.classe ? ` live-tyre-${composto.classe}` : ""}`;
      badgePneu.textContent = composto.label;
      infoPneu.appendChild(badgePneu);
      if (piloto.tyreAge != null && Number.isFinite(Number(piloto.tyreAge))) {
        const idadePneu = document.createElement("span");
        idadePneu.className = "live-tyre-age";
        idadePneu.textContent = `${piloto.tyreAge}V`;
        infoPneu.appendChild(idadePneu);
      }
      pneuCell.appendChild(infoPneu);
      tr.appendChild(pneuCell);
      adicionarCelula(tr, piloto.pitStops ?? "-", "live-pit-stops");
      adicionarCelula(tr, obterDiferencaParaLider(piloto, classificados), "live-gap");
      liveStandingsBody.appendChild(tr);
    });
  }

  function inferirEstadoPista(mensagem) {
    const bandeira = String(mensagem.Flag || mensagem.flag || "").toUpperCase();
    const texto = String(mensagem.Message || mensagem.message || "").toUpperCase();
    const categoria = String(mensagem.Category || mensagem.category || "").toUpperCase();
    const conteudo = `${bandeira} ${categoria} ${texto}`.replace(/[_-]+/g, " ");
    const estaALimpar = /\b(CLEAR|GREEN|ENDING|ENDED|WITHDRAWN|CANCELLED|CANCELED|IN THIS LAP|RESUMED)\b/.test(conteudo);

    if (/(^|[^A-Z])RED(?:\s+FLAG)?($|[^A-Z])/.test(bandeira) || /\bRED\s+FLAG\b|\bSESSION SUSPENDED\b/.test(`${categoria} ${texto}`)) return "red";
    if (/VSC|VIRTUAL SAFETY CAR/.test(conteudo)) return estaALimpar ? "green" : "vsc";
    if (/SAFETY ?CAR|SAFETYCAR|(^|\W)SC($|\W)/.test(conteudo)) return estaALimpar ? "green" : "sc";
    if (/DOUBLE YELLOW|YELLOW FLAG/.test(conteudo) || bandeira.includes("YELLOW")) return estaALimpar ? "green" : "yellow";
    if (/GREEN|CHEQUERED|CHECKERED/.test(bandeira) || /TRACK CLEAR|ALL CLEAR|GREEN FLAG|CHEQUERED FLAG|CHECKERED FLAG/.test(conteudo) || estaALimpar) return "green";
    return null;
  }

  function obterEstadoSetores(mensagens) {
    const estados = {};
    mensagens.forEach(mensagem => {
      const setorTexto = `${mensagem.Sector ?? mensagem.sector ?? ""} ${mensagem.Scope ?? mensagem.scope ?? ""}`.toUpperCase();
      const correspondencia = setorTexto.match(/(?:SECTOR|SETOR|S)\s*([123])\b/);
      const campoSetor = String(mensagem.Sector ?? mensagem.sector ?? "").trim();
      const setorNumero = correspondencia ? correspondencia[1] : /^[123]$/.test(campoSetor) ? campoSetor : null;
      const estado = inferirEstadoPista(mensagem);
      if (!setorNumero) {
        const texto = String(mensagem.Message || mensagem.message || "").toUpperCase();
        const bandeira = String(mensagem.Flag || mensagem.flag || "").toUpperCase();
        if (estado === "green" && (/TRACK CLEAR|ALL CLEAR|GREEN FLAG/.test(texto) || bandeira.includes("GREEN"))) {
          ["1", "2", "3"].forEach(numero => {
            if (!estados[numero]) estados[numero] = "green";
          });
        }
        return;
      }
      if (estados[setorNumero]) return;
      if (estado === "yellow") estados[setorNumero] = "yellow";
      else if (estado === "green") estados[setorNumero] = "green";
    });
    return estados;
  }

  function atualizarRedFlagResume() {
    if (!redFlagResume) return;
    if (redFlagResumeTime == null || redFlagResumeTime === "") {
      redFlagResume.textContent = "A aguardar direção de corrida";
      return;
    }

    const valorTimestamp = typeof redFlagResumeTime === "string" && /^\d{10,13}$/.test(redFlagResumeTime)
      ? Number(redFlagResumeTime)
      : redFlagResumeTime;
    let timestamp = typeof valorTimestamp === "number"
      ? (valorTimestamp < 1e12 ? valorTimestamp * 1000 : valorTimestamp)
      : Date.parse(valorTimestamp);
    if (!Number.isFinite(timestamp) && typeof redFlagResumeTime === "string") {
      const horaEstimada = redFlagResumeTime.match(/^(\d{1,2}):(\d{2})$/);
      if (horaEstimada) {
        const agora = new Date();
        agora.setHours(Number(horaEstimada[1]), Number(horaEstimada[2]), 0, 0);
        timestamp = agora.getTime();
      }
    }
    if (Number.isFinite(timestamp)) {
      const referencia = replayData ? replayTimeMs : Date.now();
      const segundos = Math.max(0, Math.ceil((timestamp - referencia) / 1000));
      const minutos = Math.floor(segundos / 60);
      const restoSegundos = segundos % 60;
      redFlagResume.textContent = segundos
        ? `Volta em ${String(minutos).padStart(2, "0")}:${String(restoSegundos).padStart(2, "0")}`
        : "Reinício iminente";
      return;
    }
    redFlagResume.textContent = `Reinício previsto às ${String(redFlagResumeTime)}`;
  }

  function estadoTrackStatus(statusPista) {
    if (!statusPista) return null;
    const estado = String(statusPista.state || "").toLowerCase();
    if (["green", "yellow", "sc", "vsc", "red"].includes(estado)) return estado;

    const codigo = String(statusPista.code ?? statusPista.Status ?? statusPista.status ?? "");
    const texto = String(statusPista.message ?? statusPista.Message ?? "").toUpperCase();
    if (codigo === "1" || /ALL CLEAR|TRACK CLEAR/.test(texto)) return "green";
    if (codigo === "2" || /YELLOW/.test(texto)) return "yellow";
    if (codigo === "4" || /SAFETY CAR|SC DEPLOYED/.test(texto)) return "sc";
    if (codigo === "5" || /\bRED\b/.test(texto)) return "red";
    if (codigo === "6" || /VSC|VIRTUAL SAFETY CAR/.test(texto)) return "vsc";
    if (codigo === "7" || /VSC ENDING|VSC ENDED/.test(texto)) return "green";
    return null;
  }

  function atualizarHUDPista(mensagens, fonte, estimatedResumeTime, statusPista = null) {
    raceControlState = estadoTrackStatus(statusPista) || mensagens.map(inferirEstadoPista).find(Boolean) || "green";
    sectorFlagStates = {
      ...(statusPista?.sectorFlags || {}),
      ...obterEstadoSetores(mensagens)
    };
    redFlagResumeTime = estimatedResumeTime ?? null;
    const rotulos = {
      green: ["TRACK CLEAR", "PISTA LIVRE"],
      yellow: ["YELLOW FLAG", "BANDEIRA AMARELA"],
      sc: ["SAFETY CAR", "SAFETY CAR EM PISTA"],
      vsc: ["VIRTUAL SAFETY CAR", "VIRTUAL SAFETY CAR EM PISTA"],
      red: ["RED FLAG — SESSION SUSPENDED", "BANDEIRA VERMELHA · SESSÃO SUSPENSA"]
    };
    const [titulo, localizado] = rotulos[raceControlState];
    trackStatusBanner.dataset.status = raceControlState === "sc" || raceControlState === "vsc" ? "orange" : raceControlState;
    trackStatusTitle.textContent = titulo;
    trackStatusLocalized.textContent = localizado;
    trackStatusSource.textContent = `RACE CONTROL · ${fonte}`;
    mapaBox.dataset.trackStatus = raceControlState;
    mapEventBanner.hidden = raceControlState !== "sc" && raceControlState !== "vsc";
    mapEventBanner.dataset.status = raceControlState;
    mapEventBanner.textContent = raceControlState === "sc" ? "SAFETY CAR" : "VIRTUAL SAFETY CAR";
    redFlagBanner.hidden = raceControlState !== "red";
    atualizarRedFlagResume();
    atualizarVisualizacaoTraçado();
  }

  function atualizarVisualizacaoTraçado() {
    window.PistaCircuitMap?.updateTrackStatus({
      raceControlState,
      sectorFlagStates
    });
    atualizarMarcadorSafetyCar();
  }

  function atualizarMarcadorSafetyCar() {
    if (raceControlState !== "sc" || (trackerSource !== "live" && trackerSource !== "replay")) {
      window.PistaCircuitMap?.updateSafetyCar(null);
      return;
    }
    const posicoes = projetarPosicoesWorker();
    const sc = posicoes.get("__safety_car__");
    if (sc && Number.isFinite(sc.lon) && Number.isFinite(sc.lat)) {
      window.PistaCircuitMap?.updateSafetyCar([sc.lon, sc.lat]);
      return;
    }
    const lider = trackerDrivers.find(piloto => Number(piloto.position) === 1);
    const posLider = lider && posicoes.get(String(lider.number));
    if (posLider && Number.isFinite(posLider.lon) && Number.isFinite(posLider.lat)) {
      window.PistaCircuitMap?.updateSafetyCar([posLider.lon + 0.00018, posLider.lat + 0.00012]);
    } else {
      window.PistaCircuitMap?.updateSafetyCar(null);
    }
  }

  function renderizarMensagensLive(feed, fonte = "RACE CONTROL", estimatedResumeTime = null, statusPista = null) {
    const historico = Array.isArray(feed)
      ? [...feed].sort((a, b) => Date.parse(a.Utc || a.Time || a.date || 0) - Date.parse(b.Utc || b.Time || b.date || 0))
      : [];
    atualizarHUDPista(historico.slice().reverse(), fonte, estimatedResumeTime, statusPista);
    const mensagens = historico.slice(-15).reverse();
    liveControlMessages.replaceChildren();

    if (!mensagens.length) {
      const item = document.createElement("li");
      item.textContent = "Sem mensagens de Direção de Prova registadas na última sessão.";
      liveControlMessages.appendChild(item);
      return;
    }

    mensagens.forEach(mensagem => {
      const item = document.createElement("li");
      const hora = mensagem.Utc || mensagem.Time || mensagem.Date || mensagem.date;
      const dataValida = hora ? new Date(hora) : null;
      const horaFormatada = dataValida && !Number.isNaN(dataValida.getTime())
        ? dataValida.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })
        : "--:--";
      const bandeira = mensagem.Flag || mensagem.flag || "";
      const categoria = mensagem.Category || mensagem.category || "";
      const conteudoEvento = `${bandeira} ${categoria} ${mensagem.Message || mensagem.message || ""}`.toUpperCase();
      const bandeiraNormalizada = String(bandeira).toUpperCase().replace(/[_-]+/g, " ");
      const cabecalho = document.createElement("div");
      cabecalho.className = "live-control-header";
      const horaElemento = document.createElement("time");
      horaElemento.className = "live-control-time";
      horaElemento.textContent = horaFormatada;
      if (dataValida && !Number.isNaN(dataValida.getTime())) horaElemento.dateTime = dataValida.toISOString();
      const etiquetaEvento = document.createElement("span");
      etiquetaEvento.className = "live-control-category";
      const bandeiraEtiqueta = String(bandeira).replace(/[_-]+/g, " ").trim();
      if (/(^|\W)RED(?:\s+FLAG)?($|\W)/.test(bandeiraNormalizada)
        || /\bRED\s+FLAG\b|\bCHEQUERED(?: FLAG)?\b|\bCHECKERED(?: FLAG)?\b|\bSESSION SUSPENDED\b|\bSESSION ENDED\b|\bSESSION FINISHED\b|\bEND OF SESSION\b|\bPIT EXIT CLOSED\b/.test(conteudoEvento)) {
        item.classList.add("live-flag-red");
        etiquetaEvento.textContent = [bandeiraEtiqueta, categoria].filter(Boolean).join(" - ") || "Race Control";
      } else if (/GREEN/.test(conteudoEvento)) {
        item.classList.add("live-flag-green");
        etiquetaEvento.textContent = [bandeiraEtiqueta, categoria].filter(Boolean).join(" - ") || "Track Clear";
      } else if (/BLUE|\bRAIN\b|WEATHER|WET\b/.test(conteudoEvento)) {
        item.classList.add("live-flag-blue");
        etiquetaEvento.textContent = [bandeiraEtiqueta, categoria].filter(Boolean).join(" - ") || "Weather";
      } else if (/YELLOW|INVESTIGATION|WARNING|SAFETY CAR|\bVSC\b|SLOW ZONE|INCIDENT|STEWARDS/.test(conteudoEvento)) {
        item.classList.add("live-flag-yellow");
        etiquetaEvento.textContent = [bandeiraEtiqueta, categoria].filter(Boolean).join(" - ") || "Caution";
      } else {
        item.classList.add("live-flag-neutral");
        etiquetaEvento.textContent = [bandeiraEtiqueta, categoria].filter(Boolean).join(" - ") || "Other";
      }
      cabecalho.append(horaElemento, etiquetaEvento);

      const texto = document.createElement("span");
      texto.className = "live-control-message-text";
      const textoMensagem = String(mensagem.Message || mensagem.message || "Mensagem sem descrição.");
      const siglasPilotos = new Set(trackerDrivers.map(piloto => String(piloto.code || "").toUpperCase()));
      textoMensagem.split(/(\b[A-Za-z]{3}\b)/g).forEach(parte => {
        if (siglasPilotos.has(parte.toUpperCase())) {
          const sigla = document.createElement("strong");
          sigla.className = "live-control-driver";
          sigla.textContent = parte;
          texto.appendChild(sigla);
        } else {
          texto.appendChild(document.createTextNode(parte));
        }
      });
      item.append(cabecalho, texto);
      liveControlMessages.appendChild(item);
    });
  }

  function normalizarWorkerClassificacao(payload) {
    const linhas = obterLinhasTiming(payload);
    const drivers = payload?.drivers?.Drivers || payload?.drivers || {};
    if (!Object.keys(linhas).length || !Object.keys(drivers).length) return null;
    const stints = normalizarStintsPorPiloto(payload?.openF1?.stints);
    const voltas = ultimosPorPiloto(payload?.openF1?.laps);

    return Object.entries(linhas)
      .map(([numero, dados]) => {
        const piloto = drivers[numero] || {};
        const stintTiming = obterStintsTiming(payload, numero);
        const stint = stints.get(String(numero));
        const voltaAtual = voltas.get(String(numero))?.lap_number
          ?? valorFeed(dados.NumberOfLaps ?? dados.CurrentLap ?? dados.LapNumber);
        const dadosPneu = calcularDadosPneu(stint, voltaAtual);
        const posicao = valorFeed(dados.ShowPosition ?? dados.Position);
        const intervalo = valorFeed(dados.IntervalToPositionAhead ?? dados.interval_to_position_ahead);
        const gapToLeader = valorFeed(dados.GapToLeader ?? dados.gap_to_leader);
        const ultimaVolta = voltas.get(String(numero));
        return {
          number: String(numero),
          position: posicao,
          team: piloto.TeamName || piloto.teamName || "",
          teamColor: piloto.TeamColour || piloto.teamColour || "",
          code: piloto.Tla || piloto.tla || "",
          name: piloto.FullName || piloto.fullName || piloto.RacingNumber || numero,
          compound: stint?.compound || stintTiming?.Compound || stintTiming?.compound || "",
          tyreAge: dadosPneu.tyreAge,
          pitStops: dadosPneu.pitStops,
          gapToLeader,
          intervalToAhead: intervalo,
          lapNumber: numeroDisponivel(voltaAtual),
          lapDuration: numeroDisponivel(ultimaVolta?.lap_duration),
          lapDateStart: ultimaVolta?.date_start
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

  function normalizarStintsPorPiloto(registos) {
    const stints = new Map();
    (Array.isArray(registos) ? registos : []).forEach(stint => {
      if (stint?.driver_number == null) return;
      const chave = String(stint.driver_number);
      const atual = stints.get(chave);
      const numeroStint = Number(stint.stint_number);
      const numeroAtual = Number(atual?.stint_number);
      if (!atual || !Number.isFinite(numeroAtual) || (Number.isFinite(numeroStint) && numeroStint >= numeroAtual)) {
        stints.set(chave, stint);
      }
    });
    return stints;
  }

  function calcularDadosPneu(stint, voltaAtual) {
    if (!stint) return { tyreAge: null, pitStops: null };
    const numeroStint = numeroDisponivel(stint.stint_number);
    const pitStops = numeroStint == null ? null : Math.max(0, numeroStint - 1);
    const voltasNoStint = numeroDisponivel(stint.total_laps ?? stint.TotalLaps);
    const volta = numeroDisponivel(voltaAtual);
    const voltaInicio = numeroDisponivel(stint.lap_start);
    const idadeInicial = numeroDisponivel(stint.tyre_age_at_start) ?? 0;
    const tyreAge = voltasNoStint != null
      ? Math.max(0, voltasNoStint)
      : volta != null && voltaInicio != null
      ? Math.max(0, (volta - voltaInicio) + idadeInicial)
      : null;
    return { tyreAge, pitStops };
  }

  function numeroDisponivel(valor) {
    if (valor == null || valor === "") return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
  }

  function stintsAteVoltas(stints, laps) {
    const voltasAtuais = ultimosPorPiloto(laps);
    return (Array.isArray(stints) ? stints : []).filter(stint => {
      const voltaAtual = voltasAtuais.get(String(stint.driver_number));
      const voltaInicio = numeroDisponivel(stint.lap_start);
      const numeroVoltaAtual = numeroDisponivel(voltaAtual?.lap_number);
      return voltaInicio != null && numeroVoltaAtual != null && voltaInicio <= numeroVoltaAtual;
    });
  }

  function normalizarOpenF1Classificacao(dados) {
    const pilotos = new Map((dados.drivers || []).map(piloto => [String(piloto.driver_number), piloto]));
    const stints = normalizarStintsPorPiloto(dados.stints);
    const posicoes = ultimosPorPiloto(dados.positions);
    const voltas = ultimosPorPiloto(dados.laps);
    const numeros = new Set([...posicoes.keys(), ...pilotos.keys()]);

    return [...numeros].map(numero => {
      const piloto = pilotos.get(numero) || {};
      const posicao = posicoes.get(numero) || {};
      const volta = voltas.get(numero) || {};
      const stint = stints.get(numero);
      const dadosPneu = calcularDadosPneu(stint, volta.lap_number);
      const duracaoVolta = Number(volta.lap_duration);
      return {
        number: numero,
        position: posicao.position ?? "—",
        team: piloto.team_name || "",
        teamColor: piloto.team_colour || "",
        code: piloto.name_acronym || "",
        name: piloto.full_name || piloto.broadcast_name || `Piloto ${numero}`,
        compound: stint?.compound || "",
        tyreAge: dadosPneu.tyreAge,
        pitStops: dadosPneu.pitStops,
        gapToLeader: posicao.gap_to_leader ?? posicao.GapToLeader ?? volta.gap_to_leader ?? volta.GapToLeader,
        lapNumber: Number(volta.lap_number) || 0,
        lapDuration: duracaoVolta,
        lapDateStart: volta.date_start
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
        ? "OPENF1 REPLAY"
        : "A AGUARDAR DADOS";
    liveTimingStatus.textContent = detalhe;
  }

  async function atualizarLiveTiming() {
    if (replayData || selectedRaceKey) return;
    if (liveTimingRequestAtiva) return;
    liveTimingRequestAtiva = true;
    openF1FallbackAllowed = false;
    try {
      let payload = null;
      try {
        const resposta = await fetch(F1_LIVE_URL);
        if (!resposta.ok) throw new Error(`Worker respondeu com HTTP ${resposta.status}`);
        payload = await resposta.json();
        if (!payload || payload.ok !== true) throw new Error("Resposta inválida do Worker de live timing");
      } catch (erro) {
        console.error("Erro no Worker de live timing:", erro);
        openF1FallbackAllowed = true;
      }

      if (replayData || selectedRaceKey) return;

      if (payload?.source === "f1-live") {
        const classificacao = normalizarWorkerClassificacao(payload) || [];
        const driversWorker = payload?.drivers?.Drivers || payload?.drivers?.drivers || payload?.drivers || {};
        const radioWorker = normalizarRadioWorker(payload.radio);
        renderizarClassificacao(classificacao);

        const posicoesWorker = { ...(payload.position || {}) };
        const safetyCarPosition = payload.safetyCarPosition?.Position || payload.safetyCarPosition
          || payload.safety_car_position?.Position || payload.safety_car_position;
        if (safetyCarPosition && Number.isFinite(Number(safetyCarPosition.X ?? safetyCarPosition.x))
          && Number.isFinite(Number(safetyCarPosition.Y ?? safetyCarPosition.y))) {
          posicoesWorker.__safety_car__ = {
            X: Number(safetyCarPosition.X ?? safetyCarPosition.x),
            Y: Number(safetyCarPosition.Y ?? safetyCarPosition.y)
          };
        }
        atualizarDadosRastreador("live", classificacao, posicoesWorker);
        renderizarMensagensLive(
          payload.messages?.Messages || payload.messages?.messages || payload.messages,
          "F1 LIVE",
          payload.estimatedResumeTime ?? payload.estimated_resume_time,
          payload.trackStatus
        );
        atualizarMeteorologiaLive(payload.weather);
        await atualizarConsolaRadio("worker", radioWorker.length ? payload.radio : [], driversWorker);
        sessaoEmDireto = true;
        const hora = new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        atualizarEstadoLiveTiming("live", `F1 Live Timing · atualizado às ${hora} · próxima atualização em 4 s`);
        return;
      }

      if (payload?.source === "openf1-fallback") {
        const fallback = payload.openF1 || {};
        const classificacaoFallback = normalizarOpenF1Classificacao(fallback);
        const nomeSessao = payload.sessionInfo?.name ? ` · ${payload.sessionInfo.name}` : "";
        renderizarClassificacao(classificacaoFallback);
        atualizarDadosRastreador("fallback", classificacaoFallback);
        renderizarMensagensLive(fallback.messages || payload.messages, "OPENF1");
        atualizarMeteorologiaLive(payload.weather || fallback.weather);
        await atualizarConsolaRadio("openf1", payload.radio || [], {}, fallback.drivers || [], nomeSessao);
        sessaoEmDireto = false;
        const hora = new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        atualizarEstadoLiveTiming("fallback", `Última sessão concluída OpenF1${nomeSessao} · verificação às ${hora}`);
        return;
      }

      if (payload?.source === "unavailable") {
        sessaoEmDireto = false;
        renderizarClassificacao([]);
        atualizarDadosRastreador("fallback", []);
        renderizarMensagensLive([], "OPENF1");
        atualizarEstadoLiveTiming("unavailable", "A aguardar dados do Live Timing da F1.");
        return;
      }

      const classificacaoLive = payload ? normalizarWorkerClassificacao(payload) : null;
      const radioWorker = payload ? normalizarRadioWorker(payload.radio) : [];
      const driversWorker = payload?.drivers?.Drivers || payload?.drivers?.drivers || payload?.drivers || {};
      if (radioWorker.length) {
        await atualizarConsolaRadio("worker", payload.radio, driversWorker);
      }

      if (classificacaoLive?.length) {
        renderizarClassificacao(classificacaoLive);
        const posicoesWorker = { ...(payload.position || {}) };
        const safetyCarPosition = payload.safetyCarPosition?.Position || payload.safetyCarPosition
          || payload.safety_car_position?.Position || payload.safety_car_position;
        if (safetyCarPosition && Number.isFinite(Number(safetyCarPosition.X ?? safetyCarPosition.x))
          && Number.isFinite(Number(safetyCarPosition.Y ?? safetyCarPosition.y))) {
          posicoesWorker.__safety_car__ = {
            X: Number(safetyCarPosition.X ?? safetyCarPosition.x),
            Y: Number(safetyCarPosition.Y ?? safetyCarPosition.y)
          };
        }
        atualizarDadosRastreador("live", classificacaoLive, posicoesWorker);
        const mensagens = payload.messages?.Messages || payload.messages?.messages || payload.messages;
        renderizarMensagensLive(mensagens, "WORKER", payload.estimatedResumeTime ?? payload.estimated_resume_time);
        if (!radioWorker.length) {
          await atualizarConsolaRadio("worker", [], driversWorker);
        }
        const hora = new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        atualizarEstadoLiveTiming("live", `Atualizado às ${hora} · próxima atualização em 15 s`);
        return;
      }

      if (!openF1FallbackAllowed) {
        atualizarEstadoLiveTiming(
          "unavailable",
          "Sessão F1 identificada · à espera dos feeds oficiais"
        );
        return;
      }

      const fallback = await obterFallbackOpenF1();
      const hora = new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const fallbackTemDados = fallback
        && Object.values(fallback).some(registos => Array.isArray(registos) && registos.length);
      if (fallbackTemDados) {
        const classificacaoFallback = normalizarOpenF1Classificacao(fallback);
        renderizarClassificacao(classificacaoFallback);
        atualizarDadosRastreador("fallback", classificacaoFallback);
        renderizarMensagensLive(fallback.messages, "OPENF1");
        atualizarEstadoLiveTiming("fallback", `Dados OpenF1 · verificação às ${hora}`);
      } else {
        renderizarClassificacao([]);
        atualizarDadosRastreador("fallback", []);
        renderizarMensagensLive([], "OPENF1");
        atualizarEstadoLiveTiming("unavailable", "A aguardar dados OpenF1 · nova tentativa em 15 s");
      }
      if (!sessaoEmDireto && !radioWorker.length) await carregarRadioFallback();
      else if (!radioWorker.length) await atualizarConsolaRadio("worker", [], driversWorker);
    } finally {
      liveTimingRequestAtiva = false;
    }
  }

  function corSegura(valor) {
    const cor = String(valor || "").trim();
    if (/^#[0-9a-f]{6}$/i.test(cor)) return cor;
    if (/^[0-9a-f]{6}$/i.test(cor)) return `#${cor}`;
    return "#59616A";
  }

  function obterPilotosSelecionados() {
    if (trackerMode === "all") return trackerDrivers;
    if (trackerMode === "top5") return trackerDrivers.slice(0, 5);
    if (trackerMode === "clear") return [];
    return trackerDrivers.filter(piloto => selectedTrackerDrivers.has(String(piloto.number)));
  }

  function atualizarEstadoRastreador() {
    if (!driverTrackerStatus) return;
    const selecionados = obterPilotosSelecionados().length;
    if (!trackerDrivers.length) {
      driverTrackerStatus.textContent = "À espera de posições dos pilotos.";
    } else if (trackerSource === "live" || trackerSource === "replay") {
      const comPosicaoAtiva = obterPilotosSelecionados().filter(piloto => {
        const posicao = trackerWorkerPositions[String(piloto.number)];
        return posicao && Number.isFinite(Number(posicao.X)) && Number.isFinite(Number(posicao.Y))
          && (Number(posicao.X) !== 0 || Number(posicao.Y) !== 0) && posicaoAtivaEmPista(posicao);
      }).length;
      driverTrackerStatus.textContent = comPosicaoAtiva
        ? `${comPosicaoAtiva} piloto(s) selecionado(s) · ${trackerSource === "replay" ? "posições no replay" : "coordenadas do Worker em direto"}`
        : "À espera de posições ativas em pista.";
    } else {
      driverTrackerStatus.textContent = "Marcadores ocultos · sem posições em direto";
    }
  }

  function renderizarControlosRastreador() {
    if (!driverTrackerList) return;
    driverTrackerList.replaceChildren();
    if (!trackerDrivers.length) {
      const vazio = document.createElement("span");
      vazio.textContent = "A aguardar pilotos...";
      driverTrackerList.appendChild(vazio);
      atualizarEstadoRastreador();
      return;
    }

    trackerDrivers.forEach(piloto => {
      const botao = document.createElement("button");
      const selecionado = obterPilotosSelecionados().some(item => String(item.number) === String(piloto.number));
      botao.type = "button";
      botao.className = "driver-tracker-chip";
      botao.dataset.driverNumber = String(piloto.number);
      botao.textContent = piloto.code || String(piloto.number);
      botao.title = `${piloto.name} · ${piloto.team || "Equipa"}`;
      botao.style.setProperty("--driver-color", corSegura(piloto.teamColor));
      botao.setAttribute("aria-pressed", String(selecionado));
      driverTrackerList.appendChild(botao);
    });
    driverTrackerPresets?.querySelectorAll("[data-tracker-preset]").forEach(botao => {
      botao.setAttribute("aria-pressed", String(botao.dataset.trackerPreset === trackerMode));
    });
    atualizarEstadoRastreador();
  }

  function atualizarDadosRastreador(origem, pilotos, posicoes = {}, positionsAreSvg = false) {
    trackerSource = origem;
    trackerDrivers = Array.isArray(pilotos) ? pilotos : [];
    trackerWorkerPositions = posicoes && typeof posicoes === "object" ? posicoes : {};
    trackerPositionsAreSvg = positionsAreSvg;
    renderizarControlosRastreador();
    renderizarMarcadoresRastreador();
  }

  function destacarPiloto(numero) {
    const chave = String(numero || "");
    if (!trackerDrivers.some(piloto => String(piloto.number) === chave)) return;
    if (!obterPilotosSelecionados().some(piloto => String(piloto.number) === chave)) {
      selectedTrackerDrivers = new Set(obterPilotosSelecionados().map(piloto => String(piloto.number)));
      selectedTrackerDrivers.add(chave);
      trackerMode = "custom";
    }
    focusedTrackerDriver = chave;
    renderizarControlosRastreador();
    renderizarMarcadoresRastreador();
  }

  function projetarPosicoesWorker() {
    const posicoes = Object.entries(trackerWorkerPositions)
      .map(([numero, posicao]) => [String(numero), Number(posicao?.X), Number(posicao?.Y), posicao])
      .filter(([, x, y, posicao]) => Number.isFinite(x) && Number.isFinite(y)
        && (x !== 0 || y !== 0) && posicaoAtivaEmPista(posicao));
    if (!posicoes.length) return new Map();

    if (trackerPositionsAreSvg) {
      return new Map(posicoes.map(([numero, x, y, posicao]) => [
        numero,
        {
          lon: Number.isFinite(Number(posicao?.lon)) ? Number(posicao.lon) : x,
          lat: Number.isFinite(Number(posicao?.lat)) ? Number(posicao.lat) : y,
          speed: posicao?.speed ?? null
        }
      ]));
    }

    const projected = new Map();
    posicoes.forEach(([numero, x, y, posicao]) => {
      const gps = window.PistaCircuitMap?.projectRawPoint(x, y);
      if (gps) {
        projected.set(numero, { lon: gps[0], lat: gps[1], speed: posicao?.speed ?? null });
      }
    });
    return projected;
  }

  function posicaoAtivaEmPista(posicao) {
    const emPista = posicao?.isOnTrack ?? posicao?.IsOnTrack;
    const temPosicaoLive = posicao?.hasLivePosition ?? posicao?.HasLivePosition;
    const nasBoxes = posicao?.inPit ?? posicao?.InPit ?? posicao?.isInPit ?? posicao?.IsInPit
      ?? posicao?.isPitLane ?? posicao?.IsPitLane ?? posicao?.inPitLane ?? posicao?.InPitLane
      ?? posicao?.pitLane ?? posicao?.PitLane ?? posicao?.pitStatus ?? posicao?.PitStatus;
    const booleano = valor => ["true", "1", "yes", "on", "ontrack", "on track", "active"]
      .includes(String(valor).toLowerCase().replace(/[_-]+/g, " "));
    const estaNasBoxes = ["true", "1", "yes", "pit", "in pit", "pit lane", "boxes", "box"]
      .includes(String(nasBoxes).toLowerCase().replace(/[_-]+/g, " "));
    if (emPista != null && !booleano(emPista)) return false;
    if (temPosicaoLive != null && !booleano(temPosicaoLive)) return false;
    return nasBoxes == null || !estaNasBoxes;
  }

  function renderizarMarcadoresRastreador() {
    const selecionados = trackerSource === "live" || trackerSource === "replay" ? obterPilotosSelecionados() : [];
    const posicoesLive = selecionados.length ? projetarPosicoesWorker() : new Map();
    window.PistaCircuitMap?.updateDrivers(selecionados, posicoesLive, focusedTrackerDriver);
    atualizarMarcadorSafetyCar();
  }

  function configurarRastreador() {
    driverTrackerPresets?.addEventListener("click", evento => {
      const botao = evento.target.closest("[data-tracker-preset]");
      if (!botao) return;
      trackerMode = botao.dataset.trackerPreset;
      selectedTrackerDrivers.clear();
      if (trackerMode === "clear" || !obterPilotosSelecionados().some(piloto => String(piloto.number) === focusedTrackerDriver)) {
        focusedTrackerDriver = "";
      }
      renderizarControlosRastreador();
      renderizarMarcadoresRastreador();
    });
    driverTrackerList?.addEventListener("click", evento => {
      const botao = evento.target.closest("[data-driver-number]");
      if (!botao) return;
      const numero = String(botao.dataset.driverNumber);
      if (trackerMode !== "custom") {
        selectedTrackerDrivers = new Set(obterPilotosSelecionados().map(piloto => String(piloto.number)));
        trackerMode = "custom";
      }
      if (selectedTrackerDrivers.has(numero) && focusedTrackerDriver === numero) {
        selectedTrackerDrivers.delete(numero);
        focusedTrackerDriver = "";
      } else {
        selectedTrackerDrivers.add(numero);
        focusedTrackerDriver = numero;
      }
      renderizarControlosRastreador();
      renderizarMarcadoresRastreador();
    });
    liveStandingsBody?.addEventListener("click", evento => {
      const botao = evento.target.closest("[data-focus-driver]");
      if (botao) destacarPiloto(botao.dataset.focusDriver);
    });
  }

  function normalizarRadioWorker(feed) {
    const registos = Array.isArray(feed)
      ? feed
      : feed?.Radio || feed?.radio || feed?.Messages || [];
    return registos.map(item => {
      const url = item.recordingUrl || item.recording_url || item.url || "";
      const hora = item.Utc || item.utc || item.date || item.Time || "";
      const numero = String(item.RacingNumber || item.racingNumber || item.driver_number || "");
      if (!url || !numero) return null;
      return {
        key: `${numero}|${hora}|${url}`,
        number: numero,
        time: hora,
        url,
        source: "worker"
      };
    }).filter(Boolean).slice(-30).reverse();
  }

  function normalizarRadioOpenF1(feed) {
    return (Array.isArray(feed) ? feed : []).map(item => {
      const url = item.recording_url || item.recordingUrl || "";
      const hora = item.date || item.Utc || "";
      const numero = String(item.driver_number || item.RacingNumber || "");
      if (!url || !numero) return null;
      return {
        key: `${numero}|${hora}|${url}`,
        number: numero,
        time: hora,
        url,
        source: "openf1"
      };
    }).filter(Boolean).slice(-30).reverse();
  }

  async function obterDriversOpenF1(sessionKey = selectedRaceKey || "latest") {
    const agora = Date.now();
    const validadeCache = radioDriversCache?.length ? 600000 : 120000;
    if (radioDriversCacheKey === sessionKey && agora - radioDriversCacheAt < validadeCache) {
      return radioDriversCache || [];
    }
    const drivers = await pedirJsonOpenF1(`/drivers?session_key=${encodeURIComponent(sessionKey)}`);
    radioDriversCache = Array.isArray(drivers) ? drivers : [];
    radioDriversCacheKey = sessionKey;
    radioDriversCacheAt = agora;
    return radioDriversCache;
  }

  async function obterRadioFallbackOpenF1() {
    const agora = Date.now();
    if (radioFallbackCache && agora - radioFallbackAttemptedAt < 600000) return radioFallbackCache;
    if (agora - radioFallbackAttemptedAt < 120000) {
      return radioFallbackCache || { entries: [], drivers: [], sessionKey: "" };
    }
    radioFallbackAttemptedAt = agora;

    let sessionKey = "latest";
    let entries = await pedirJsonOpenF1("/team_radio?session_key=latest");
    if (!Array.isArray(entries) || !entries.length) {
      const anos = [new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() - 2];
      const sessoes = [];
      for (const ano of anos) {
        const resultado = await pedirJsonOpenF1(`/sessions?year=${ano}`);
        if (Array.isArray(resultado)) sessoes.push(...resultado);
      }

      const candidatas = sessoes
        .filter(sessao => sessao.session_key && Date.parse(sessao.date_start || sessao.date_end || 0) <= agora)
        .sort((a, b) => Date.parse(b.date_end || b.date_start || 0) - Date.parse(a.date_end || a.date_start || 0))
        .slice(0, 6);
      for (const sessao of candidatas) {
        const registos = await pedirJsonOpenF1(`/team_radio?session_key=${encodeURIComponent(sessao.session_key)}`);
        if (Array.isArray(registos) && registos.length) {
          entries = registos;
          sessionKey = String(sessao.session_key);
          break;
        }
      }
    } else if (entries[0]?.session_key) {
      sessionKey = String(entries[0].session_key);
    }

    const drivers = Array.isArray(entries) && entries.length
      ? await obterDriversOpenF1(sessionKey)
      : [];
    const resultado = {
      entries: Array.isArray(entries) ? entries : [],
      drivers,
      sessionKey
    };
    if (resultado.entries.length) radioFallbackCache = resultado;
    return resultado;
  }

  function obterPerfilRadio(numero) {
    const worker = radioWorkerDrivers[numero] || radioWorkerDrivers[Number(numero)] || {};
    const openF1 = radioOpenF1Drivers.find(piloto => String(piloto.driver_number) === String(numero)) || {};
    const local = radioDriverProfileFallbacks[String(numero)] || {};
    const codigo = openF1.name_acronym || worker.Tla || worker.tla || local.code || "";
    const nome = openF1.full_name || openF1.broadcast_name || worker.FullName || worker.fullName || worker.RacingNumber || `Piloto ${numero}`;
    const foto = local.headshot || openF1.headshot_url || worker.HeadshotUrl || worker.headshotUrl || "";
    return {
      code: codigo || String(numero),
      name: nome,
      team: openF1.team_name || worker.TeamName || worker.teamName || "Equipa",
      color: corSegura(openF1.team_colour || worker.TeamColour || worker.teamColour),
      headshot: /^https:\/\//i.test(foto) && !/\/(?:d_driver_fallback_image|fallback|placeholder|silhouette)\.(?:png|webp|jpe?g)(?:[?#].*)?$/i.test(foto) ? foto : ""
    };
  }

  function formatarHoraRadio(valor) {
    const data = valor ? new Date(valor) : null;
    return data && !Number.isNaN(data.getTime())
      ? data.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      : "Hora indisponível";
  }

  function renderizarFiltroRadio() {
    if (!teamRadioDriverFilter) return;
    const filtroAtual = teamRadioDriverFilter.value;
    const numeros = [...new Set(radioItems.map(item => item.number))];
    teamRadioDriverFilter.replaceChildren();
    const todos = document.createElement("option");
    todos.value = "all";
    todos.textContent = "Todos os pilotos";
    teamRadioDriverFilter.appendChild(todos);
    numeros.forEach(numero => {
      const perfil = obterPerfilRadio(numero);
      const opcao = document.createElement("option");
      opcao.value = numero;
      opcao.textContent = `${perfil.code} · ${perfil.name}`;
      teamRadioDriverFilter.appendChild(opcao);
    });
    teamRadioDriverFilter.value = numeros.includes(filtroAtual) ? filtroAtual : "all";
  }

  function renderizarListaRadio() {
    if (!teamRadioList) return;
    const filtro = teamRadioDriverFilter?.value || "all";
    const filtrados = radioItems.filter(item => filtro === "all" || item.number === filtro);
    teamRadioList.replaceChildren();
    if (!filtrados.length) {
      const vazio = document.createElement("p");
      vazio.className = "team-radio-empty";
      vazio.textContent = "Ainda não há áudios disponíveis para este filtro.";
      teamRadioList.appendChild(vazio);
      return;
    }

    const fragmento = document.createDocumentFragment();
    filtrados.forEach(item => {
      const perfil = obterPerfilRadio(item.number);
      const cartao = document.createElement("article");
      cartao.className = `team-radio-entry${item.key === radioAudioTrackKey && teamRadioAudio && !teamRadioAudio.paused ? " is-playing" : ""}`;
      cartao.style.setProperty("--driver-color", perfil.color);

      const avatar = document.createElement("span");
      avatar.className = "team-radio-avatar";
      const sigla = document.createElement("span");
      sigla.className = "team-radio-avatar-code";
      sigla.textContent = perfil.code;
      avatar.appendChild(sigla);
      if (perfil.headshot) {
        avatar.classList.add("has-photo");
        const imagem = document.createElement("img");
        imagem.src = perfil.headshot;
        imagem.alt = "";
        imagem.loading = "lazy";
        imagem.referrerPolicy = "no-referrer";
        imagem.addEventListener("error", () => {
          imagem.style.display = "none";
          avatar.classList.remove("has-photo");
        }, { once: true });
        avatar.appendChild(imagem);
      }

      const copia = document.createElement("span");
      copia.className = "team-radio-copy";
      const equipa = document.createElement("span");
      equipa.className = "team-radio-team";
      equipa.textContent = String(perfil.team || "EQUIPA").toUpperCase();
      const nome = document.createElement("span");
      nome.className = "team-radio-name";
      nome.textContent = `${perfil.code} · ${perfil.name}`;
      const meta = document.createElement("span");
      meta.className = "team-radio-meta";
      meta.textContent = formatarHoraRadio(item.time);
      copia.append(equipa, nome, meta);

      const onda = document.createElement("span");
      onda.className = "team-radio-wave";
      onda.setAttribute("aria-hidden", "true");
      const alturas = [5, 9, 6, 14, 19, 10, 16, 22, 13, 8, 20, 15, 7, 21, 17, 11, 6, 14, 9, 5];
      alturas.forEach(h => {
        const barra = document.createElement("span");
        barra.style.setProperty("--bar-h", `${h}px`);
        onda.appendChild(barra);
      });

      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "team-radio-play";
      botao.dataset.radioKey = item.key;
      const aReproduzir = item.key === radioAudioTrackKey && teamRadioAudio && !teamRadioAudio.paused;
      botao.textContent = aReproduzir ? "Ⅱ" : "▶";
      botao.setAttribute("aria-label", `${aReproduzir ? "Pausar" : "Reproduzir"} rádio de ${perfil.name}`);

      cartao.append(avatar, copia, onda, botao);
      fragmento.appendChild(cartao);
    });
    teamRadioList.appendChild(fragmento);
  }

  async function atualizarConsolaRadio(origem, feed, drivers = {}, driversOpenF1 = null, detalhe = "") {
    const normalizados = origem === "worker" ? normalizarRadioWorker(feed) : normalizarRadioOpenF1(feed);
    if (!normalizados.length && origem === "worker" && radioDataSource === "worker" && radioItems.length) {
      teamRadioStatus.textContent = "A aguardar novas comunicações do Worker · a mostrar os últimos áudios recebidos.";
      return;
    }

    if (radioDataSource && radioDataSource !== origem && !driversOpenF1?.length) radioOpenF1Drivers = [];
    radioDataSource = origem;
    radioItems = normalizados;
    radioWorkerDrivers = drivers && typeof drivers === "object" ? (drivers.Drivers || drivers.drivers || drivers) : {};
    if (Array.isArray(driversOpenF1) && driversOpenF1.length) radioOpenF1Drivers = driversOpenF1;
    if (radioItems.length && !radioOpenF1Drivers.length) radioOpenF1Drivers = await obterDriversOpenF1();

    const perfis = [...new Set(radioItems.map(item => item.number))].map(numero => {
      const perfil = obterPerfilRadio(numero);
      return [numero, perfil.code, perfil.name, perfil.team, perfil.color, perfil.headshot];
    });
    const assinatura = JSON.stringify([origem, radioItems.map(item => item.key), perfis]);
    if (assinatura !== radioItemsSignature) {
      radioItemsSignature = assinatura;
      renderizarFiltroRadio();
      renderizarListaRadio();
    }
    if (radioItems.length) {
      const descricaoOrigem = origem === "worker" ? "Rádio em direto do Worker" : "Áudios OpenF1";
      teamRadioStatus.textContent = `${descricaoOrigem}${detalhe ? ` · ${detalhe}` : ""} · ${radioItems.length} comunicação(ões)`;
    } else {
      teamRadioStatus.textContent = origem === "worker"
        ? "Sem rádio do Worker neste momento; a procurar áudios OpenF1."
        : "Não foram encontrados áudios na sessão atual nem nas sessões anteriores consultadas.";
    }
  }

  async function reproduzirRadio(item) {
    if (!teamRadioAudio) return;
    if (item.key === radioAudioTrackKey && !teamRadioAudio.paused) {
      teamRadioAudio.pause();
      return;
    }
    radioAudioTrackKey = item.key;
    teamRadioAudio.src = item.url;
    renderizarListaRadio();
    try {
      await teamRadioAudio.play();
    } catch (erro) {
      console.error("Não foi possível reproduzir o áudio da rádio:", erro);
      teamRadioStatus.textContent = "O navegador não conseguiu reproduzir este áudio. Tenta novamente ou verifica a ligação.";
      renderizarListaRadio();
    }
  }

  function configurarConsolaRadio() {
    teamRadioDriverFilter?.addEventListener("change", renderizarListaRadio);
    teamRadioList?.addEventListener("click", evento => {
      const botao = evento.target.closest("[data-radio-key]");
      if (!botao) return;
      const item = radioItems.find(registo => registo.key === botao.dataset.radioKey);
      if (item) reproduzirRadio(item);
    });
    teamRadioAudio?.addEventListener("play", () => {
      teamRadioStatus.textContent = "A reproduzir comunicação de rádio.";
      renderizarListaRadio();
    });
    teamRadioAudio?.addEventListener("pause", renderizarListaRadio);
    teamRadioAudio?.addEventListener("ended", renderizarListaRadio);
    teamRadioAudio?.addEventListener("error", () => {
      console.error("Falha ao carregar o áudio Team Radio:", teamRadioAudio.error);
      teamRadioStatus.textContent = "Não foi possível carregar este áudio de rádio.";
      renderizarListaRadio();
    });
  }

  async function carregarRadioFallback() {
    const fallbackRadio = await obterRadioFallbackOpenF1();
    const sessao = fallbackRadio.sessionKey && fallbackRadio.sessionKey !== "latest"
      ? `sessão ${fallbackRadio.sessionKey}`
      : "última sessão disponível";
    await atualizarConsolaRadio("openf1", fallbackRadio.entries, {}, fallbackRadio.drivers, sessao);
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

  function timestampEvento(evento) {
    if (typeof evento?.t === "number" && Number.isFinite(evento.t)) return evento.t;
    const valor = evento?.date || evento?.date_start || evento?.Utc || evento?.utc || evento?.Time;
    const timestamp = Date.parse(valor || "");
    return Number.isFinite(timestamp) ? timestamp : null;
  }

  function ordenarEventos(registos) {
    return (Array.isArray(registos) ? registos : [])
      .map(evento => ({ evento, timestamp: timestampEvento(evento) }))
      .filter(item => item.timestamp != null)
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  function eventosAte(ordenados, timestamp) {
    let inicio = 0;
    let fim = ordenados.length;
    while (inicio < fim) {
      const meio = (inicio + fim) >> 1;
      if (ordenados[meio].timestamp <= timestamp) inicio = meio + 1;
      else fim = meio;
    }
    return ordenados.slice(0, inicio).map(item => item.evento);
  }

  function formatarDuracaoReplay(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const horas = Math.floor(total / 3600);
    const minutos = Math.floor((total % 3600) / 60);
    const segundos = total % 60;
    return horas
      ? `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}`
      : `${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}`;
  }

  function abrirDrawerCorridas(aberto) {
    raceDrawer.classList.toggle("is-open", aberto);
    raceDrawer.setAttribute("aria-hidden", String(!aberto));
    raceDrawerBackdrop.hidden = !aberto;
    raceDrawerToggle.setAttribute("aria-expanded", String(aberto));
    document.body.classList.toggle("race-drawer-open", aberto);
    if (aberto) raceDrawerClose.focus();
  }

  function gerarAbasAnuais() {
    raceYearTabs.replaceChildren();
    const anoAtual = new Date().getFullYear();
    const anoMax = Math.max(2027, anoAtual);
    const anos = Array.from({ length: Math.max(1, anoMax - 2025) }, (_, index) => 2026 + index);
    anos.forEach(ano => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "race-year-tab";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(ano === raceListYear));
      tab.textContent = String(ano);
      tab.addEventListener("click", () => carregarCorridasAno(ano));
      raceYearTabs.appendChild(tab);
    });
  }

  async function obterCorridasAno(ano) {
    if (raceListCache.has(ano)) return raceListCache.get(ano);
    let pedido = raceListRequests.get(ano);
    if (!pedido) {
      pedido = (async () => {
        let corridas = [];
        try {
          if (window.OpenF1Cache) {
            corridas = await window.OpenF1Cache.getRacesByYear(ano);
          } else {
            throw new Error("OpenF1Cache indisponível.");
          }
        } catch (errOpenF1) {
          console.warn(`OpenF1 direta falhou para ${ano}, a tentar Worker:`, errOpenF1);
          const resposta = await fetch(`${F1_RACES_URL}?year=${encodeURIComponent(ano)}`);
          const payload = await resposta.json();
          if (!resposta.ok || payload?.ok !== true) {
            throw new Error(payload?.error || `Worker respondeu com HTTP ${resposta.status}.`);
          }
          corridas = Array.isArray(payload.races) ? payload.races : [];
        }
        raceListCache.set(ano, corridas);
        return corridas;
      })();
      raceListRequests.set(ano, pedido);
    }
    try {
      return await pedido;
    } finally {
      if (raceListRequests.get(ano) === pedido) raceListRequests.delete(ano);
    }
  }

  async function carregarCorridasAno(ano) {
    const generation = ++raceListGeneration;
    raceListYear = ano;
    raceYearTabs.querySelectorAll(".race-year-tab").forEach(tab => {
      tab.setAttribute("aria-selected", String(Number(tab.textContent) === ano));
    });
    raceList.replaceChildren();
    const estado = document.createElement("p");
    estado.className = "race-list-status";
    estado.textContent = `A carregar corridas de ${ano}...`;
    raceList.appendChild(estado);
    try {
      const corridas = await obterCorridasAno(ano);
      if (generation !== raceListGeneration) return;
      raceList.replaceChildren();
      if (!corridas.length) {
        estado.textContent = `Ainda não há corridas concluídas em ${ano}.`;
        raceList.appendChild(estado);
        return;
      }
      corridas.slice().reverse().forEach(corrida => {
        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "race-list-item";
        botao.dataset.sessionKey = String(corrida.session_key);
        botao.setAttribute("aria-current", String(String(corrida.session_key) === selectedRaceKey));
        const titulo = document.createElement("strong");
        titulo.textContent = corrida.meeting_name || corrida.circuit_short_name || "Grande Prémio";
        const circuito = document.createElement("span");
        circuito.textContent = [
          corrida.circuit_short_name,
          corrida.country_name,
          new Date(corrida.date_start).toLocaleDateString("pt-PT", { day: "2-digit", month: "short", year: "numeric" })
        ].filter(Boolean).join(" · ");
        botao.append(titulo, circuito);
        botao.addEventListener("click", () => {
          abrirDrawerCorridas(false);
          carregarCorrida(corrida.session_key);
        });
        raceList.appendChild(botao);
      });
    } catch (erro) {
      if (generation !== raceListGeneration) return;
      console.error(`Não foi possível carregar as corridas de ${ano}.`, erro);
      estado.textContent = `Erro ao carregar corridas: ${erro.message}`;
      raceList.replaceChildren(estado);
    }
  }

  function obterCircuitoPorNome(sessionInfo) {
    const nome = normalizarTexto([
      sessionInfo.circuit_short_name,
      sessionInfo.location,
      sessionInfo.country_name
    ].join(" "));
    const circuitoId = Object.entries(INFO_CIRCUITOS).find(([, info]) =>
      info.termos.some(termo => nome.includes(normalizarTexto(termo)))
    )?.[0];
    return circuitoId ? {
      circuitId: circuitoId,
      Location: { locality: sessionInfo.location || "", country: sessionInfo.country_name || "" }
    } : null;
  }

  async function obterGeojsonCircuito(mapaId) {
    if (circuitGeojsonCache.has(mapaId)) return circuitGeojsonCache.get(mapaId);
    let pedido = circuitGeojsonRequests.get(mapaId);
    if (!pedido) {
      pedido = (async () => {
        const resposta = await fetch(`${URL_MAPAS}${mapaId}.geojson`);
        if (!resposta.ok) throw new Error(`Mapa respondeu com HTTP ${resposta.status}.`);
        const geojson = await resposta.json();
        circuitGeojsonCache.set(mapaId, geojson);
        return geojson;
      })();
      circuitGeojsonRequests.set(mapaId, pedido);
    }
    try {
      return await pedido;
    } finally {
      if (circuitGeojsonRequests.get(mapaId) === pedido) circuitGeojsonRequests.delete(mapaId);
    }
  }

  async function carregarMapaReplay(sessionInfo, bundleOrLocations, generation = locationGeneration) {
    if (generation !== locationGeneration) return;
    configurarControlosMapa();

    const circuitConfig = window.resolveCircuitConfig?.(sessionInfo) || null;
    const circuitoFallback = obterCircuitoPorNome(sessionInfo);
    const mapaId = circuitConfig?.bacingerId || (circuitoFallback && MAPA_CIRCUITOS[circuitoFallback.circuitId]);
    const turnos = circuitConfig?.turns ?? (circuitoFallback ? INFO_CIRCUITOS[circuitoFallback.circuitId]?.curvas : null);
    infoCurvas.textContent = turnos ? `${turnos} curvas` : "-- curvas";

    let bacingerCoords = null;
    if (mapaId) {
      try {
        const geojson = await obterGeojsonCircuito(mapaId);
        if (generation !== locationGeneration) return;
        const feature = geojson.features?.at(0);
        const rawGeom = feature?.geometry;
        const coords = rawGeom?.type === "MultiLineString"
          ? rawGeom.coordinates?.flat()
          : rawGeom?.coordinates;
        if (coords?.length) {
          bacingerCoords = coords;
          if (!turnos && feature.properties?.turns) {
            infoCurvas.textContent = `${feature.properties.turns} curvas`;
          }
        }
      } catch (erro) {
        console.warn("Não foi possível carregar o GeoJSON auxiliar do circuito.", erro);
      }
    }

    if (generation !== locationGeneration) return;
    window.PistaCircuitMap?.loadCircuit(sessionInfo, { circuitConfig, bacingerCoords });

    const bundle = bundleOrLocations && !Array.isArray(bundleOrLocations) ? bundleOrLocations : null;
    let trackTelemetry = bundle?.trackTelemetry || null;
    if (!trackTelemetry && Array.isArray(bundleOrLocations) && bundleOrLocations.length) {
      const compactAll = window.OpenF1Cache?.compactLocationRecords(bundleOrLocations) || [];
      const porPiloto = new Map();
      compactAll.forEach(p => {
        if (!porPiloto.has(p.d)) porPiloto.set(p.d, []);
        porPiloto.get(p.d).push(p);
      });
      const melhorPiloto = [...porPiloto.values()].sort((a, b) => b.length - a.length)[0] || [];
      melhorPiloto.sort((a, b) => a.t - b.t);
      const t0 = melhorPiloto[0]?.t || 0;
      const umaVolta = melhorPiloto.filter(p => p.t <= t0 + 130000);
      trackTelemetry = {
        locations: umaVolta.length >= 15 ? umaVolta : melhorPiloto,
        carData: []
      };
    }
    if (!trackTelemetry) {
      trackTelemetry = { locations: [], carData: [] };
    }

    window.PistaCircuitMap?.setTrackTelemetry({
      sessionInfo,
      trackTelemetry,
      laps: bundle?.laps || replayData?.openF1?.laps || [],
      drivers: bundle?.drivers || replayData?.openF1?.drivers || [],
      bacingerCoords
    });
    atualizarVisualizacaoTraçado();
  }

  function indexarLocalizacoes(registos) {
    const porPiloto = new Map();
    const vistos = new Set();
    (Array.isArray(registos) ? registos : []).forEach(ponto => {
      const numero = String(ponto.driver_number ?? ponto.d ?? "");
      const timestamp = typeof ponto.t === "number" ? ponto.t : timestampEvento(ponto);
      const x = Number(ponto.x);
      const y = Number(ponto.y);
      if (!numero || timestamp == null || !Number.isFinite(x) || !Number.isFinite(y)) return;
      if (x === 0 && y === 0) return;
      const chave = `${numero}|${timestamp}`;
      if (vistos.has(chave)) return;
      vistos.add(chave);
      if (!porPiloto.has(numero)) porPiloto.set(numero, []);
      porPiloto.get(numero).push({ timestamp, x, y });
    });
    porPiloto.forEach(pontos => pontos.sort((a, b) => a.timestamp - b.timestamp));
    return porPiloto;
  }

  function indexarCarData(registos) {
    const porPiloto = new Map();
    const vistos = new Set();
    (Array.isArray(registos) ? registos : []).forEach(amostra => {
      const numero = String(amostra.driver_number ?? amostra.d ?? "");
      const timestamp = typeof amostra.t === "number" ? amostra.t : timestampEvento(amostra);
      const speed = Number(amostra.speed ?? amostra.s);
      const drs = Number(amostra.drs ?? 0);
      if (!numero || timestamp == null || !Number.isFinite(speed)) return;
      const chave = `${numero}|${timestamp}`;
      if (vistos.has(chave)) return;
      vistos.add(chave);
      if (!porPiloto.has(numero)) porPiloto.set(numero, []);
      porPiloto.get(numero).push({ timestamp, speed, drs });
    });
    porPiloto.forEach(pontos => pontos.sort((a, b) => a.timestamp - b.timestamp));
    return porPiloto;
  }

  function boundsDaAmostraLocalizacao(registos, inicio, fim) {
    const validos = (Array.isArray(registos) ? registos : []).filter(ponto => {
      const x = Number(ponto.x);
      const y = Number(ponto.y);
      const timestamp = timestampEvento(ponto);
      return timestamp != null && timestamp >= inicio && timestamp <= fim
        && Number.isFinite(x) && Number.isFinite(y) && (x !== 0 || y !== 0);
    });
    const voltas = (replayData?.openF1?.laps || [])
      .filter(volta => {
        const dataInicio = Date.parse(volta.date_start || "");
        const duracao = Number(volta.lap_duration) * 1000;
        return Number.isFinite(dataInicio) && duracao > 40000
          && dataInicio >= inicio && dataInicio + duracao <= fim
          && !volta.is_pit_out_lap;
      })
      .sort((a, b) => Number(a.lap_duration) - Number(b.lap_duration));
    const volta = voltas[0];
    const voltaInicio = volta ? Date.parse(volta.date_start) : NaN;
    const voltaFim = voltaInicio + Number(volta?.lap_duration) * 1000;
    let amostra = volta
      ? validos.filter(ponto => {
        const ts = timestampEvento(ponto);
        return String(ponto.driver_number ?? ponto.d) === String(volta.driver_number)
          && ts != null && ts >= voltaInicio && ts <= voltaFim;
      })
      : [];
    if (amostra.length < 20) {
      const pontosPorPiloto = new Map();
      validos.forEach(ponto => {
        const numero = String(ponto.driver_number ?? ponto.d ?? "");
        if (!numero) return;
        if (!pontosPorPiloto.has(numero)) pontosPorPiloto.set(numero, []);
        pontosPorPiloto.get(numero).push(ponto);
      });
      amostra = [...pontosPorPiloto.values()].sort((a, b) => b.length - a.length)[0] || [];
    }
    if (amostra.length < 15) return null;
    const xs = amostra.map(ponto => Number(ponto.x));
    const ys = amostra.map(ponto => Number(ponto.y));
    const bounds = {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys)
    };
    return bounds.maxX > bounds.minX && bounds.maxY > bounds.minY ? bounds : null;
  }

  function obterIndiceJanelaLocalizacao(timestamp) {
    return Math.floor(timestamp / LOCATION_WINDOW_STEP_MS);
  }

  function intervaloJanelaLocalizacao(indice) {
    const inicio = indice * LOCATION_WINDOW_STEP_MS;
    return {
      inicio: Math.max(replayStartMs, inicio),
      fim: Math.min(replayEndMs, inicio + LOCATION_WINDOW_MS)
    };
  }

  function localizacaoJanelaEmCache(indice, timestamp) {
    if (!locationWindows.has(indice)) return false;
    const cobertura = locationWindowCoverage.get(indice);
    return !cobertura || (timestamp >= cobertura.inicio && timestamp <= cobertura.fim);
  }

  async function pedirLocalizacaoOpenF1(url, signal) {
    const anterior = openF1LocationFetchQueue;
    let libertar;
    openF1LocationFetchQueue = new Promise(resolve => { libertar = resolve; });
    await anterior;
    try {
      if (signal?.aborted) throw new Error("Pedido de localização cancelado.");
      return await fetch(url, signal ? { signal } : undefined);
    } finally {
      libertar();
    }
  }

  async function carregarJanelaLocalizacao(indice, sessionKey = selectedRaceKey, generation = locationGeneration) {
    if (localizacaoJanelaEmCache(indice, replayTimeMs)) return locationWindows.get(indice);
    const requestKey = `${generation}:${sessionKey}:${indice}`;
    if (locationRequestInFlight) {
      if (locationRequestKey === requestKey && !locationRequestController?.signal.aborted) {
        return locationRequestInFlight;
      }
      locationRequestController?.abort();
      await locationRequestInFlight;
      if (localizacaoJanelaEmCache(indice, replayTimeMs)) return locationWindows.get(indice);
      if (generation !== locationGeneration || sessionKey !== selectedRaceKey
        || locationRequestTargetKey !== requestKey) return null;
      return carregarJanelaLocalizacao(indice, sessionKey, generation);
    }
    if (generation !== locationGeneration || sessionKey !== selectedRaceKey
      || locationRequestTargetKey !== requestKey) return null;

    const { inicio, fim } = intervaloJanelaLocalizacao(indice);
    const controller = new AbortController();
    locationRequestController = controller;
    locationRequestKey = requestKey;
    const pedido = (async () => {
      const inicioDados = locationWindowShort.has(indice)
        ? Math.max(replayStartMs, replayTimeMs - 15000)
        : inicio;
      const fimDados = locationWindowShort.has(indice)
        ? Math.min(replayEndMs, replayTimeMs + 30000)
        : fim;
      try {
        let locData = [];
        let carData = [];
        if (window.OpenF1Cache) {
          const win = await window.OpenF1Cache.getWindowTelemetry(
            sessionKey,
            indice,
            inicioDados,
            fimDados,
            replayData?.sessionInfo,
            { signal: controller.signal }
          );
          locData = Array.isArray(win?.location) ? win.location : [];
          carData = Array.isArray(win?.car_data) ? win.car_data : [];
        } else {
          const query = `session_key=${encodeURIComponent(sessionKey)}&date>=${new Date(inicioDados).toISOString()}&date<=${new Date(fimDados).toISOString()}`;
          const url = `${OPENF1_WORKER_BASE}/location?${query}`;
          const resp = await pedirLocalizacaoOpenF1(url, controller.signal);
          locData = resp.status === 404 ? [] : await resp.json();
        }
        if (generation !== locationGeneration || sessionKey !== selectedRaceKey) return null;

        locationWindows.set(indice, locData);
        carDataWindows.set(indice, carData);
        locationWindowCoverage.set(indice, { inicio: inicioDados, fim: fimDados });
        replayData.locationIndex = indexarLocalizacoes([...locationWindows.values()].flat());
        replayData.carDataIndex = indexarCarData([...carDataWindows.values()].flat());
        if (!locationBoundsGps && locData.length >= 15) {
          locationBoundsGps = boundsDaAmostraLocalizacao(locData, inicioDados, fimDados);
          if (!replayData.trackBundle?.trackTelemetry?.locations?.length) {
            await carregarMapaReplay(replayData.sessionInfo, locData, generation);
          }
        }
        return locData;
      } catch (erro) {
        if (controller.signal.aborted || erro?.name === "AbortError") return null;
        if (generation === locationGeneration) locationWindowFailures.set(indice, Date.now());
        console.error(`Não foi possível carregar a janela de telemetria ${indice + 1}.`, erro);
        return null;
      } finally {
        if (locationRequestController === controller) {
          locationRequestController = null;
          locationRequestInFlight = null;
          locationRequestKey = "";
        }
      }
    })();
    locationRequestInFlight = pedido;
    return pedido;
  }

  function solicitarJanelaLocalizacao(timestamp) {
    const indice = obterIndiceJanelaLocalizacao(timestamp);
    const sessionKey = selectedRaceKey;
    const requestKey = `${locationGeneration}:${sessionKey}:${indice}`;
    locationRequestTargetKey = requestKey;
    if (locationRequestTimer != null) clearTimeout(locationRequestTimer);
    locationRequestTimer = null;
    if (locationRequestKey && locationRequestKey !== requestKey) {
      locationRequestController?.abort();
    }
    if (localizacaoJanelaEmCache(indice, timestamp)) return;
    if (locationRequestKey === requestKey && locationRequestInFlight
      && !locationRequestController?.signal.aborted) return;
    const falhaEm = locationWindowFailures.get(indice);
    if (falhaEm && Date.now() - falhaEm < 30000) return;
    const generation = locationGeneration;
    const carregar = () => {
      locationRequestTimer = null;
      if (locationRequestTargetKey !== requestKey) return;
      carregarJanelaLocalizacao(indice, sessionKey, generation).then(dados => {
        if (dados == null || generation !== locationGeneration || !replayData) return;
        if (!localizacaoJanelaEmCache(indice, replayTimeMs)) {
          solicitarJanelaLocalizacao(replayTimeMs);
          return;
        }
        locationWindowFailures.delete(indice);
        const localizacoes = posicoesReplay(replayTimeMs);
        atualizarDadosRastreador("replay", trackerDrivers, localizacoes, true);
      });
    };
    locationRequestTimer = setTimeout(carregar, replayPlaying ? 0 : 450);
  }

  function posicoesReplay(timestamp) {
    const localizacoes = replayData?.locationIndex;
    const carData = replayData?.carDataIndex;
    if (!localizacoes?.size || !window.PistaCircuitMap) return {};
    const result = {};

    const interpolarVelocidade = numero => {
      const amostras = carData?.get(numero);
      if (!amostras?.length) return null;
      let lo = 0;
      let hi = amostras.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (amostras[mid].timestamp <= timestamp) lo = mid + 1;
        else hi = mid;
      }
      const prev = amostras[lo - 1];
      const next = amostras[lo];
      if (!prev || timestamp - prev.timestamp > MAX_LOCATION_GAP_MS) return null;
      let speed = prev.speed;
      if (next && next.timestamp > prev.timestamp && next.timestamp - prev.timestamp <= MAX_LOCATION_GAP_MS) {
        const frac = Math.max(0, Math.min(1, (timestamp - prev.timestamp) / (next.timestamp - prev.timestamp)));
        speed += (next.speed - prev.speed) * frac;
      }
      return Math.round(speed);
    };

    localizacoes.forEach((pontos, numero) => {
      let inicio = 0;
      let fim = pontos.length;
      while (inicio < fim) {
        const meio = (inicio + fim) >> 1;
        if (pontos[meio].timestamp <= timestamp) inicio = meio + 1;
        else fim = meio;
      }
      const anterior = pontos[inicio - 1];
      const seguinte = pontos[inicio];
      if (!anterior) return;
      const idade = timestamp - anterior.timestamp;
      if (idade > MAX_LOCATION_GAP_MS) return;
      let x = anterior.x;
      let y = anterior.y;
      if (seguinte && seguinte.timestamp > anterior.timestamp
        && seguinte.timestamp - anterior.timestamp <= MAX_LOCATION_GAP_MS) {
        const fracao = Math.max(0, Math.min(1,
          (timestamp - anterior.timestamp) / (seguinte.timestamp - anterior.timestamp)
        ));
        x += (seguinte.x - anterior.x) * fracao;
        y += (seguinte.y - anterior.y) * fracao;
      }
      const gps = window.PistaCircuitMap.projectRawPoint(x, y);
      if (!gps) return;
      result[numero] = {
        X: gps[0],
        Y: gps[1],
        lon: gps[0],
        lat: gps[1],
        speed: interpolarVelocidade(numero),
        isOnTrack: true
      };
    });
    return result;
  }

  function atualizarControlosReplay() {
    const decorrido = Math.max(0, replayTimeMs - replayStartMs);
    const total = Math.max(0, replayEndMs - replayStartMs);
    replaySeek.max = String(Math.max(0, Math.ceil(total / 1000)));
    replaySeek.value = String(Math.min(Number(replaySeek.max), Math.floor(decorrido / 1000)));
    replayClock.textContent = `${formatarDuracaoReplay(decorrido)} / ${formatarDuracaoReplay(total)}`;
    cronometro.textContent = formatarDuracaoReplay(decorrido);
    replayPlay.innerHTML = replayPlaying ? "Ⅱ <span>Pause</span>" : "▶ <span>Play</span>";
    replayPlay.setAttribute("aria-label", replayPlaying ? "Pausar replay" : "Reproduzir replay");
  }

  function renderizarEstadoReplay() {
    if (!replayData) return;
    const tempo = replayTimeMs;
    const dados = replayData.openF1;
    solicitarJanelaLocalizacao(tempo);
    const locationsAte = posicoesReplay(tempo);
    const positions = eventosAte(replayData.indexes.positions, tempo);
    const laps = eventosAte(replayData.indexes.laps, tempo);
    const stints = stintsAteVoltas(dados.stints, laps)
      .map(stint => ({ ...stint, total_laps: null }));
    const drivers = dados.drivers;
    const classificacao = normalizarOpenF1Classificacao({ positions, stints, laps, drivers });
    atualizarDadosRastreador("replay", classificacao, locationsAte, true);
    renderizarClassificacao(classificacao);

    const mensagens = eventosAte(replayData.indexes.messages, tempo);
    const reinicio = replayData.indexes.messages.find(item => item.timestamp > tempo
      && /GREEN FLAG|SESSION RESUMED|TRACK CLEAR|ALL CLEAR|RESUMED|RESTART/i.test(item.evento.message || ""));
    renderizarMensagensLive(mensagens, "OPENF1 REPLAY", reinicio?.timestamp || null);
    atualizarMeteorologiaLive(eventosAte(replayData.indexes.weather, tempo));

    const radios = eventosAte(replayData.indexes.radio, tempo);
    if (radioAudioTrackKey && !radios.some(item => {
      const url = item.recording_url || item.recordingUrl || "";
      const time = item.date || item.Utc || "";
      const number = String(item.driver_number || item.RacingNumber || "");
      return `${number}|${time}|${url}` === radioAudioTrackKey;
    })) {
      teamRadioAudio.pause();
    }
    atualizarConsolaRadio("openf1", radios, {}, drivers, "Replay da corrida");
    const voltas = laps.map(item => Number(item.lap_number)).filter(Number.isFinite);
    replayCurrentLap.textContent = `VOLTA ${voltas.length ? Math.max(...voltas) : "—"}`;
    atualizarControlosReplay();
    replayLastPanelSecond = Math.floor(tempo / 1000);
  }

  function atualizarMarcadoresReplay() {
    if (!replayData) return;
    trackerWorkerPositions = posicoesReplay(replayTimeMs);
    renderizarMarcadoresRastreador();
  }

  function avancarReplay(timestampFrame) {
    if (!replayPlaying || !replayData) return;
    if (!replayLastFrameAt) replayLastFrameAt = timestampFrame;
    const delta = Math.min(timestampFrame - replayLastFrameAt, 250);
    replayLastFrameAt = timestampFrame;
    replayTimeMs = Math.min(replayEndMs, replayTimeMs + delta * replaySpeed);
    replaySeek.value = String(Math.floor((replayTimeMs - replayStartMs) / 1000));
    if (Math.floor(replayTimeMs / 1000) !== replayLastPanelSecond) {
      renderizarEstadoReplay();
    } else {
      atualizarMarcadoresReplay();
      atualizarControlosReplay();
    }
    if (replayTimeMs >= replayEndMs) {
      replayPlaying = false;
      replayLastFrameAt = 0;
      atualizarControlosReplay();
      return;
    }
    replayFrame = requestAnimationFrame(avancarReplay);
  }

  async function carregarCorrida(sessionKey) {
    const previousRaceKey = selectedRaceKey;
    if (previousRaceKey && replayData) {
      locationRaceCache.set(previousRaceKey, {
        windows: new Map(locationWindows),
        carWindows: new Map(carDataWindows),
        coverage: new Map(locationWindowCoverage),
        shortWindows: new Set(locationWindowShort),
        bounds: locationBoundsGps
      });
    }
    if (locationRequestTimer != null) clearTimeout(locationRequestTimer);
    locationRequestTimer = null;
    locationRequestTargetKey = "";
    locationRequestController?.abort();
    selectedRaceKey = String(sessionKey || "");
    const generation = ++locationGeneration;
    const cachedLocation = locationRaceCache.get(selectedRaceKey);
    locationWindows = cachedLocation ? new Map(cachedLocation.windows) : new Map();
    carDataWindows = cachedLocation ? new Map(cachedLocation.carWindows) : new Map();
    locationWindowCoverage = cachedLocation ? new Map(cachedLocation.coverage) : new Map();
    locationWindowShort = cachedLocation ? new Set(cachedLocation.shortWindows) : new Set();
    locationWindowFailures = new Map();
    locationBoundsGps = cachedLocation?.bounds || null;
    focusedTrackerDriver = "";
    replayLastPanelSecond = -1;
    replayPlaying = false;
    cancelAnimationFrame(replayFrame);
    replayData = null;
    replaySeek.disabled = true;
    replayPlay.disabled = true;
    document.querySelectorAll(".replay-speeds button").forEach(botao => { botao.disabled = true; });
    badgeEstado.textContent = "A CARREGAR REPLAY";
    badgeEstado.classList.remove("em-direto");
    nomeSessao.textContent = "A carregar dados históricos OpenF1...";
    atualizarEstadoLiveTiming("unavailable", "A carregar dados históricos da corrida selecionada.");
    try {
      let targetKey = selectedRaceKey;
      let sessionHint = null;

      for (const lista of raceListCache.values()) {
        const match = lista.find(r => String(r.session_key) === targetKey);
        if (match) {
          sessionHint = match;
          break;
        }
      }

      if (!targetKey) {
        const anoAtual = new Date().getFullYear();
        for (const ano of [anoAtual, 2026]) {
          try {
            const lista = await obterCorridasAno(ano);
            if (lista.length) {
              sessionHint = lista[lista.length - 1];
              targetKey = String(sessionHint.session_key);
              break;
            }
          } catch {
            // tenta próximo ano
          }
        }
      }

      const cacheKey = targetKey || "__latest__";
      let payload = replayRaceCache.get(cacheKey);
      let trackBundle = null;

      if (window.OpenF1Cache && targetKey) {
        const bundleRes = await window.OpenF1Cache.getSessionBundle(targetKey, sessionHint);
        trackBundle = bundleRes?.bundle || null;
      }

      if (!payload) {
        if (trackBundle?.replayExtras && window.OpenF1Cache?.isSessionFinished(trackBundle.sessionInfo)) {
          const sInfo = trackBundle.sessionInfo;
          payload = {
            ok: true,
            source: "openf1-replay",
            sessionInfo: {
              ...sInfo,
              sessionKey: String(sInfo.session_key || targetKey),
              name: sInfo.meeting_name || sInfo.name || sInfo.session_name || "Corrida",
              dateStart: sInfo.date_start || sInfo.dateStart,
              dateEnd: sInfo.date_end || sInfo.dateEnd,
              circuitShortName: sInfo.circuit_short_name || sInfo.circuitShortName || "",
              countryName: sInfo.country_name || sInfo.countryName || "",
              location: sInfo.location || ""
            },
            openF1: {
              ...trackBundle.replayExtras,
              drivers: trackBundle.drivers,
              laps: trackBundle.laps,
              sessionKey: String(targetKey)
            }
          };
          replayRaceCache.set(cacheKey, payload);
        } else {
          let pedido = replayRaceRequests.get(cacheKey);
          if (!pedido) {
            const requestRaceKey = targetKey;
            pedido = (async () => {
              let respostaPayload = null;
              try {
                const url = requestRaceKey
                  ? `${F1_LIVE_URL}?session_key=${encodeURIComponent(requestRaceKey)}`
                  : F1_LIVE_URL;
                const resposta = await fetch(url);
                const json = await resposta.json();
                if (resposta.ok && json?.ok === true && json.source === "openf1-replay") {
                  respostaPayload = json;
                }
              } catch (workerErr) {
                console.warn("Worker /f1-live falhou, a usar OpenF1 direta:", workerErr);
              }

              if (!respostaPayload && window.OpenF1Cache && requestRaceKey) {
                const fallbackOpenF1 = await window.OpenF1Cache.fetchReplayFallbackFromOpenF1(requestRaceKey);
                const sInfo = trackBundle?.sessionInfo || sessionHint || { session_key: requestRaceKey };
                respostaPayload = {
                  ok: true,
                  source: "openf1-replay",
                  sessionInfo: {
                    ...sInfo,
                    sessionKey: String(sInfo.session_key || requestRaceKey),
                    name: sInfo.meeting_name || sInfo.name || sInfo.session_name || "Corrida",
                    dateStart: sInfo.date_start || sInfo.dateStart,
                    dateEnd: sInfo.date_end || sInfo.dateEnd,
                    circuitShortName: sInfo.circuit_short_name || sInfo.circuitShortName || "",
                    countryName: sInfo.country_name || sInfo.countryName || "",
                    location: sInfo.location || ""
                  },
                  openF1: { ...fallbackOpenF1, sessionKey: String(requestRaceKey) }
                };
              }

              if (!respostaPayload) {
                throw new Error("Não foi possível obter os dados da corrida OpenF1.");
              }
              const resolvedKey = String(respostaPayload.sessionInfo?.sessionKey || requestRaceKey || "");
              if (resolvedKey) replayRaceCache.set(resolvedKey, respostaPayload);
              replayRaceCache.set(cacheKey, respostaPayload);
              return respostaPayload;
            })();
            replayRaceRequests.set(cacheKey, pedido);
          }
          try {
            payload = await pedido;
          } finally {
            if (replayRaceRequests.get(cacheKey) === pedido) replayRaceRequests.delete(cacheKey);
          }
        }
      }

      if (generation !== locationGeneration) return;
      const mergedSessionInfo = {
        ...(sessionHint || {}),
        ...(trackBundle?.sessionInfo || {}),
        ...(payload.sessionInfo || {})
      };
      if (!trackBundle && window.OpenF1Cache && mergedSessionInfo.sessionKey) {
        const bundleRes = await window.OpenF1Cache.getSessionBundle(mergedSessionInfo.sessionKey, mergedSessionInfo);
        trackBundle = bundleRes?.bundle || null;
      }
      if (trackBundle && payload.openF1 && window.OpenF1Cache?.isSessionFinished(mergedSessionInfo) && !trackBundle.replayExtras) {
        window.OpenF1Cache.saveSessionReplayExtras(mergedSessionInfo.sessionKey, mergedSessionInfo, {
          positions: payload.openF1.positions || [],
          stints: payload.openF1.stints || [],
          messages: payload.openF1.messages || [],
          weather: payload.openF1.weather || [],
          radio: payload.openF1.radio || [],
          unavailableFeeds: payload.openF1.unavailableFeeds || []
        });
      }

      payload.sessionInfo = mergedSessionInfo;
      if (trackBundle?.drivers?.length && (!payload.openF1?.drivers?.length)) {
        payload.openF1.drivers = trackBundle.drivers;
      }
      if (trackBundle?.laps?.length && (!payload.openF1?.laps?.length)) {
        payload.openF1.laps = trackBundle.laps;
      }
      payload.trackBundle = trackBundle;
      replayData = payload;

      const info = payload.sessionInfo;
      const openF1 = payload.openF1 || {};
      selectedRaceKey = String(info.sessionKey || info.session_key || targetKey);

      if (window.OpenF1Cache && !locationWindows.size) {
        const cachedWinList = await window.OpenF1Cache.loadCachedWindowsForSession(selectedRaceKey);
        cachedWinList.forEach(w => {
          locationWindows.set(w.windowIndex, w.location || []);
          carDataWindows.set(w.windowIndex, w.car_data || []);
          locationWindowCoverage.set(w.windowIndex, { inicio: w.inicio, fim: w.fim });
        });
      }

      replayData.indexes = {
        positions: ordenarEventos(openF1.positions),
        stints: ordenarEventos(openF1.stints),
        laps: ordenarEventos(openF1.laps),
        messages: ordenarEventos(openF1.messages),
        weather: ordenarEventos(openF1.weather),
        radio: ordenarEventos(openF1.radio)
      };
      replayData.locationIndex = indexarLocalizacoes([...locationWindows.values()].flat());
      replayData.carDataIndex = indexarCarData([...carDataWindows.values()].flat());

      replayStartMs = Date.parse(info.dateStart || info.date_start || "");
      replayEndMs = Date.parse(info.dateEnd || info.date_end || "");
      const latestEvent = Math.max(...Object.values(replayData.indexes)
        .flatMap(index => index.length ? [index[index.length - 1].timestamp] : []));
      if (!Number.isFinite(replayStartMs)) replayStartMs = latestEvent;
      if (!Number.isFinite(replayEndMs) || replayEndMs <= replayStartMs) replayEndMs = latestEvent;
      if (!Number.isFinite(replayStartMs) || !Number.isFinite(replayEndMs) || replayEndMs <= replayStartMs) {
        throw new Error("A corrida não contém uma duração de replay válida.");
      }
      replayTimeMs = replayStartMs;
      const venue = [info.circuitShortName, info.countryName].filter(Boolean).join(" · ");
      nomeGP.textContent = info.name || info.meeting_name || "Grande Prémio";
      nomeCircuito.textContent = info.circuitShortName || "—";
      localidade.textContent = [info.location, info.countryName].filter(Boolean).join(", ") || "—";
      nomeSessao.textContent = `Replay histórico · ${venue || info.year} · ${new Date(replayStartMs).toLocaleDateString("pt-PT", { day: "2-digit", month: "long", year: "numeric" })}`;
      badgeEstado.textContent = "REPLAY HISTÓRICO";
      badgeEstado.classList.remove("em-direto");
      sessaoEmDireto = false;
      await carregarMapaReplay(info, trackBundle || [], generation);
      if (generation !== locationGeneration) return;
      trackerMode = "all";
      replaySeek.disabled = false;
      replayPlay.disabled = false;
      document.querySelectorAll(".replay-speeds button").forEach(botao => { botao.disabled = false; });
      if (openF1.unavailableFeeds?.length) {
        atualizarEstadoLiveTiming("fallback", `Replay carregado; dados indisponíveis: ${openF1.unavailableFeeds.join(", ")}.`);
      } else {
        atualizarEstadoLiveTiming("fallback", `Replay OpenF1 · ${info.circuitShortName || info.location || "corrida"} · ${new Date(replayStartMs).toLocaleDateString("pt-PT")}`);
      }
      renderizarEstadoReplay();
      raceList.querySelectorAll(".race-list-item").forEach(botao => {
        botao.setAttribute("aria-current", String(botao.dataset.sessionKey === selectedRaceKey));
      });
    } catch (erro) {
      if (generation !== locationGeneration) return;
      console.error("Erro ao carregar corrida histórica OpenF1.", erro);
      replayData = null;
      badgeEstado.textContent = "ERRO NO REPLAY";
      nomeSessao.textContent = erro.message;
      renderizarClassificacao([]);
      atualizarDadosRastreador("fallback", []);
      renderizarMensagensLive([], "OPENF1");
      atualizarEstadoLiveTiming("unavailable", `Não foi possível carregar a corrida: ${erro.message}`);
    }
  }

  function configurarReplay() {
    raceDrawerToggle.addEventListener("click", () => abrirDrawerCorridas(true));
    raceDrawerClose.addEventListener("click", () => abrirDrawerCorridas(false));
    raceDrawerBackdrop.addEventListener("click", () => abrirDrawerCorridas(false));
    document.addEventListener("keydown", evento => {
      if (evento.key === "Escape" && raceDrawer.classList.contains("is-open")) {
        abrirDrawerCorridas(false);
        raceDrawerToggle.focus();
      }
    });
    replayPlay.addEventListener("click", () => {
      if (!replayData) return;
      if (replayPlaying) {
        replayPlaying = false;
        replayLastFrameAt = 0;
        cancelAnimationFrame(replayFrame);
        atualizarControlosReplay();
        return;
      }
      if (replayTimeMs >= replayEndMs) replayTimeMs = replayStartMs;
      if (locationRequestTimer != null) clearTimeout(locationRequestTimer);
      locationRequestTimer = null;
      replayPlaying = true;
      replayLastFrameAt = 0;
      replayFrame = requestAnimationFrame(avancarReplay);
      atualizarControlosReplay();
    });
    replaySeek.addEventListener("input", () => {
      if (!replayData) return;
      replayTimeMs = Math.min(replayEndMs, replayStartMs + Number(replaySeek.value) * 1000);
      renderizarEstadoReplay();
    });
    document.querySelectorAll("[data-replay-speed]").forEach(botao => {
      botao.addEventListener("click", () => {
        replaySpeed = Number(botao.dataset.replaySpeed);
        document.querySelectorAll("[data-replay-speed]").forEach(item => {
          item.setAttribute("aria-pressed", String(item === botao));
        });
      });
    });
    gerarAbasAnuais();
    carregarCorridasAno(raceListYear);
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
    if (!openF1FallbackAllowed || openF1Unauthorized) return null;
    try {
      const agora = Date.now();
      const inicioPedido = Math.max(agora, openF1NextRequestAt);
      openF1NextRequestAt = inicioPedido + 450;
      const espera = inicioPedido - agora;
      if (espera > 0) await new Promise(resolve => setTimeout(resolve, espera));
      if (!openF1FallbackAllowed || openF1Unauthorized) return null;

      const url = `${OPENF1_WORKER_BASE}${caminho}`;
      const resp = caminho.startsWith("/location?")
        ? await pedirLocalizacaoOpenF1(url)
        : await fetch(url);
      if (!resp.ok) {
        if (resp.status === 401 || resp.status === 403) openF1Unauthorized = true;
        console.warn(`OpenF1 via Worker respondeu com HTTP ${resp.status} (${caminho}).`);
        return null;
      }
      const dados = await resp.json();
      return Array.isArray(dados) ? dados : null;
    } catch (erro) {
      console.error(`Falha ao consultar OpenF1 via Worker (${caminho}).`, erro);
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
        caminhoLoc = `/location?session_key=${sessionKey}&driver_number=${voltaEscolhida.driver_number}&date>=${dIni}&date<=${dFim}`;
      }
    } else if (driverFallback && sessao.date_start) {
      const inicioMs = Date.parse(sessao.date_start);
      const fimMs = inicioMs + 3 * 60 * 1000;
      if (Number.isFinite(inicioMs) && Number.isFinite(fimMs)) {
        const dIni = encodeURIComponent(new Date(inicioMs).toISOString());
        const dFim = encodeURIComponent(new Date(fimMs).toISOString());
        caminhoLoc = `/location?session_key=${sessionKey}&driver_number=${driverFallback}&date>=${dIni}&date<=${dFim}`;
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

  function sincronizarSlidersCalibracao(fineTuning) {
    if (!fineTuning) return;
    if (calibOffsetLat) {
      calibOffsetLat.value = String(fineTuning.offsetLat ?? 0);
      if (calibLatVal) calibLatVal.textContent = Number(fineTuning.offsetLat ?? 0).toFixed(4);
    }
    if (calibOffsetLon) {
      calibOffsetLon.value = String(fineTuning.offsetLon ?? 0);
      if (calibLonVal) calibLonVal.textContent = Number(fineTuning.offsetLon ?? 0).toFixed(4);
    }
    if (calibRotation) {
      calibRotation.value = String(fineTuning.rotation ?? 0);
      if (calibRotVal) calibRotVal.textContent = `${Math.round(fineTuning.rotation ?? 0)}°`;
    }
    if (calibScale) {
      calibScale.value = String(fineTuning.scale ?? 1);
      if (calibScaleVal) calibScaleVal.textContent = `${Number(fineTuning.scale ?? 1).toFixed(2)}x`;
    }
  }

  function atualizarIndicadorCache({ state, detail }) {
    if (!mapCacheStatus || !mapCacheStatusText) return;
    mapCacheStatus.dataset.state = state || "ready";
    if (state === "cached") {
      mapCacheStatusText.textContent = "TRACK DATA · CACHED";
    } else if (state === "fetching") {
      mapCacheStatusText.textContent = "FETCHING API...";
    } else if (state === "error") {
      mapCacheStatusText.textContent = "TRACK DATA · OFFLINE";
    } else {
      mapCacheStatusText.textContent = detail ? `TRACK DATA · ${detail}` : "TRACK DATA";
    }
  }

  function configurarControlosMapa() {
    if (mapControlsConfigured) return;
    mapControlsConfigured = true;

    window.OpenF1Cache?.setStatusListener(atualizarIndicadorCache);

    window.PistaCircuitMap?.init({
      container: mapaPista,
      onDriverFocus: numero => destacarPiloto(numero),
      onStateChange: state => sincronizarSlidersCalibracao(state?.fineTuning)
    });

    document.getElementById("zoom-in")?.addEventListener("click", () => {
      window.PistaCircuitMap?.zoomIn();
    });
    document.getElementById("zoom-out")?.addEventListener("click", () => {
      window.PistaCircuitMap?.zoomOut();
    });
    document.getElementById("zoom-reset")?.addEventListener("click", () => {
      window.PistaCircuitMap?.resetCamera();
    });

    if (toggleTelemetryCardsBtn && window.PistaCircuitMap) {
      toggleTelemetryCardsBtn.setAttribute("aria-pressed", String(Boolean(window.PistaCircuitMap.getState().showTelemetryCards)));
    }

    toggleTelemetryCardsBtn?.addEventListener("click", () => {
      const visivel = window.PistaCircuitMap?.toggleTelemetryCards();
      toggleTelemetryCardsBtn.setAttribute("aria-pressed", String(Boolean(visivel)));
    });

    toggle3DViewBtn?.addEventListener("click", () => {
      const ativo = window.PistaCircuitMap?.toggle3DView();
      toggle3DViewBtn.setAttribute("aria-pressed", String(Boolean(ativo)));
    });

    toggleColorModeBtn?.addEventListener("click", () => {
      const modo = window.PistaCircuitMap?.toggleColorMode();
      const emSetores = modo === "sectors";
      toggleColorModeBtn.setAttribute("aria-pressed", String(emSetores));
    });

    mapCalibrateToggle?.addEventListener("click", () => {
      if (!mapCalibratePanel) return;
      const abrir = mapCalibratePanel.hidden;
      mapCalibratePanel.hidden = !abrir;
      mapCalibrateToggle.setAttribute("aria-expanded", String(abrir));
      if (abrir) {
        sincronizarSlidersCalibracao(window.PistaCircuitMap?.getState()?.fineTuning);
      }
    });

    const aplicarAjuste = () => {
      const updated = window.PistaCircuitMap?.setFineTuning({
        offsetLat: Number(calibOffsetLat?.value || 0),
        offsetLon: Number(calibOffsetLon?.value || 0),
        rotation: Number(calibRotation?.value || 0),
        scale: Number(calibScale?.value || 1)
      });
      sincronizarSlidersCalibracao(updated);
      if (replayData) atualizarMarcadoresReplay();
    };

    calibOffsetLat?.addEventListener("input", aplicarAjuste);
    calibOffsetLon?.addEventListener("input", aplicarAjuste);
    calibRotation?.addEventListener("input", aplicarAjuste);
    calibScale?.addEventListener("input", aplicarAjuste);

    calibResetBtn?.addEventListener("click", () => {
      const resetado = window.PistaCircuitMap?.resetFineTuning();
      sincronizarSlidersCalibracao(resetado);
      if (replayData) atualizarMarcadoresReplay();
    });

    clearCacheBtn?.addEventListener("click", async () => {
      await window.OpenF1Cache?.clearCache();
      raceListCache.clear();
      replayRaceCache.clear();
      locationRaceCache.clear();
      locationWindows.clear();
      carDataWindows.clear();
      locationWindowCoverage.clear();
      atualizarIndicadorCache({ state: "ready", detail: "CACHE LIMPA" });
    });
  }

  async function carregarMapaCircuito(circuito, temporada) {
    configurarControlosMapa();
    const circuitId = circuito.circuitId;
    const circuitConfig = window.CIRCUITS_GEO_CONFIG?.[circuitId] || null;
    const curvas = circuitConfig?.turns ?? INFO_CIRCUITOS[circuitId]?.curvas ?? null;
    infoCurvas.textContent = curvas ? `${curvas} curvas` : "-- curvas";

    let bacingerCoords = null;
    const mapaId = circuitConfig?.bacingerId || MAPA_CIRCUITOS[circuitId];
    if (mapaId) {
      try {
        const geojson = await obterGeojsonCircuito(mapaId);
        const feature = geojson.features?.at(0);
        if (feature?.geometry?.coordinates?.length) {
          bacingerCoords = feature.geometry.coordinates;
        }
      } catch (e) {
        console.warn("GeoJSON auxiliar indisponível:", e);
      }
    }

    const sessionStub = {
      circuit_short_name: circuito.circuitName || circuito.Location?.locality || circuitId,
      location: circuito.Location?.locality || "",
      country_name: circuito.Location?.country || ""
    };
    window.PistaCircuitMap?.loadCircuit(sessionStub, { circuitConfig, bacingerCoords });

    try {
      const sessoes = await obterSessoesCandidatasOpenF1(circuito, temporada);
      for (const sessao of sessoes.slice(0, 2)) {
        const res = await obterCoordenadasSessaoOpenF1(sessao);
        if (res?.coords?.length) {
          const compactLocs = res.coords.map(([x, y], idx) => ({ d: 0, t: idx * 300, x, y }));
          window.PistaCircuitMap?.setTrackTelemetry({
            sessionInfo: sessao,
            trackTelemetry: { locations: compactLocs, carData: [] },
            laps: [],
            drivers: [],
            bacingerCoords
          });
          return;
        }
      }
    } catch (e) {
      console.error("Erro mapa:", e);
    }
  }

  async function carregarMeteorologia(lat, long) {
    try {
      const url = `${URL_METEO}?latitude=${lat}&longitude=${long}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m`;
      const resp = await fetch(url);
      if (!resp.ok) return;
      const data = await resp.json();
      if (data.current && !meteoLiveRecebida) {
        atualizarTemperatura(tempAr, tempArBar, data.current.temperature_2m, -10, 50);
        atualizarHumidade(data.current.relative_humidity_2m);
        atualizarChuva(data.current.precipitation);
        atualizarVento(data.current.wind_speed_10m, data.current.wind_direction_10m);
      }
    } catch (e) {
      console.error("Erro meteorologia:", e);
    }
  }

  function definirArcoTemperatura(barraElemento, dotElemento, percentual) {
    if (!barraElemento) return;
    const pct = Math.min(100, Math.max(0, Number(percentual) || 0));
    if (barraElemento.tagName && barraElemento.tagName.toLowerCase() === "path") {
      barraElemento.style.strokeDashoffset = String(100 - pct);
      if (dotElemento) {
        const angleDeg = 150 + (pct / 100) * 240;
        const rad = (angleDeg * Math.PI) / 180;
        const cx = 70 + 46 * Math.cos(rad);
        const cy = 66 + 46 * Math.sin(rad);
        dotElemento.setAttribute("cx", cx.toFixed(2));
        dotElemento.setAttribute("cy", cy.toFixed(2));
      }
    } else {
      barraElemento.style.width = `${pct}%`;
    }
  }

  function atualizarTemperatura(valorElemento, barraElemento, valor, minimo, maximo) {
    if (valor == null || valor === "" || !Number.isFinite(Number(valor))) return;
    const temperatura = Number(valor);
    valorElemento.textContent = `${temperatura.toFixed(1)} °C`;
    const percentual = Math.min(100, Math.max(0, ((temperatura - minimo) / (maximo - minimo)) * 100));
    const dot = barraElemento === tempArBar ? tempArDot : barraElemento === tempPistaBar ? tempPistaDot : null;
    definirArcoTemperatura(barraElemento, dot, percentual);
    barraElemento.parentElement?.parentElement?.setAttribute("aria-valuenow", String(temperatura));
  }

  function atualizarHumidade(valor) {
    if (valor == null || valor === "" || !Number.isFinite(Number(valor))) return;
    const humidadeAtual = Math.min(100, Math.max(0, Number(valor)));
    humidade.textContent = `${Math.round(humidadeAtual)} %`;
    humidadeBar.style.width = `${humidadeAtual}%`;
    humidadeBar.parentElement.setAttribute("aria-valuenow", String(humidadeAtual));
  }

  function atualizarChuva(valor) {
    if (valor == null || valor === "" || !Number.isFinite(Number(valor))) return;
    const precipitacao = Math.max(0, Number(valor));
    const molhado = precipitacao > 0;
    chuva.textContent = `${precipitacao.toFixed(1)} mm`;
    rainConditionLabel.textContent = molhado ? "PRECIPITAÇÃO DETETADA" : "PISTA SECA";
    weatherRain.dataset.state = molhado ? "wet" : "dry";
  }

  function atualizarVento(velocidade, direcao) {
    if (velocidade != null && velocidade !== "" && Number.isFinite(Number(velocidade))) {
      vento.textContent = `${Number(velocidade).toFixed(1)} km/h`;
    }
    if (direcao == null || direcao === "" || !Number.isFinite(Number(direcao))) return;
    const graus = ((Number(direcao) % 360) + 360) % 360;
    const direcoes = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const pontoCardeal = direcoes[Math.round(graus / 45) % direcoes.length];
    windDirectionIcon.style.transform = `rotate(${graus}deg)`;
    windDirectionCaption.textContent = `${pontoCardeal} / ${Math.round(graus)}°`;
  }

  function atualizarMeteorologiaLive(feed) {
    const registos = Array.isArray(feed) ? feed : feed && typeof feed === "object" ? [feed] : [];
    const weather = registos.at(-1);
    if (!weather) {
      tempAr.textContent = "-- °C";
      definirArcoTemperatura(tempArBar, tempArDot, 0);
      tempArBar.parentElement?.parentElement?.setAttribute("aria-valuenow", "0");
      tempPista.textContent = "-- °C";
      definirArcoTemperatura(tempPistaBar, tempPistaDot, 0);
      tempPistaBar.parentElement?.parentElement?.setAttribute("aria-valuenow", "0");
      humidade.textContent = "-- %";
      humidadeBar.style.width = "0%";
      humidadeBar.parentElement.setAttribute("aria-valuenow", "0");
      chuva.textContent = "-- mm";
      rainConditionLabel.textContent = "SEM DADOS NESTE INSTANTE";
      weatherRain.dataset.state = "dry";
      vento.textContent = "-- km/h";
      windDirectionIcon.style.transform = "";
      windDirectionCaption.textContent = "DIREÇÃO INDISPONÍVEL";
      meteoLiveRecebida = false;
      return false;
    }

    tempAr.textContent = "-- °C";
    definirArcoTemperatura(tempArBar, tempArDot, 0);
    tempArBar.parentElement?.parentElement?.setAttribute("aria-valuenow", "0");
    tempPista.textContent = "-- °C";
    definirArcoTemperatura(tempPistaBar, tempPistaDot, 0);
    tempPistaBar.parentElement?.parentElement?.setAttribute("aria-valuenow", "0");
    humidade.textContent = "-- %";
    humidadeBar.style.width = "0%";
    humidadeBar.parentElement.setAttribute("aria-valuenow", "0");
    chuva.textContent = "-- mm";
    weatherRain.dataset.state = "dry";
    vento.textContent = "-- km/h";
    windDirectionIcon.style.transform = "";
    windDirectionCaption.textContent = "DIREÇÃO INDISPONÍVEL";

    const airTemperature = weather.air_temperature ?? weather.AirTemp ?? weather.airTemperature;
    const trackTemperature = weather.track_temperature ?? weather.TrackTemp ?? weather.trackTemperature;
    const humidityValue = weather.humidity ?? weather.Humidity;
    const rainfall = weather.rainfall ?? weather.Rainfall;
    const windSpeed = weather.wind_speed ?? weather.WindSpeed ?? weather.windSpeed;
    const windDirection = weather.wind_direction ?? weather.WindDirection ?? weather.windDirection;
    const hasData = [airTemperature, trackTemperature, humidityValue, rainfall, windSpeed, windDirection]
      .some(value => value != null && value !== "" && Number.isFinite(Number(value)));
    if (!hasData) return false;

    if (airTemperature != null) atualizarTemperatura(tempAr, tempArBar, airTemperature, -10, 50);
    if (trackTemperature != null) atualizarTemperatura(tempPista, tempPistaBar, trackTemperature, 0, 80);
    if (humidityValue != null) atualizarHumidade(humidityValue);
    if (rainfall != null) atualizarChuva(rainfall);
    if (windSpeed != null) atualizarVento(Number(windSpeed) * 3.6, windDirection);
    meteoLiveRecebida = true;
    return true;
  }

  async function carregarDadosOpenF1(localizacao) {
    let meteoCarregada = false;
    try {
      const weatherArr = await pedirJsonOpenF1("/weather?session_key=latest");
      if (!meteoLiveRecebida) meteoCarregada = atualizarMeteorologiaLive(weatherArr);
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
      sessaoEmDireto = emDireto;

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

  configurarControlosMapa();
  configurarRastreador();
  configurarConsolaRadio();
  configurarReplay();
  carregarCorrida("");
});