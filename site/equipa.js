// Página de equipa: lê ?equipa=slug e apresenta os dados fixos e da época atual.
const EPOCA = new Date().getFullYear();
const API = "https://api.jolpi.ca/ergast/f1";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = id => document.getElementById(id);
const iniciais = n => n.split(" ").map(p => p[0]).join("").slice(0, 2).toUpperCase();
const val = v => (v === null || v === undefined ? "—" : v);
const posicaoNumerica = resultado => {
  const posicao = resultado.positionText ?? resultado.position;
  return /^\d+$/.test(String(posicao)) ? Number(posicao) : NaN;
};

// slogan por equipa (opcional: também aceita t.slogan em equipas-data.js)
const SLOGANS = { alpine: "Born to race" };

// cor da equipa -> variáveis CSS (o menu continua vermelho: usa --team, a equipa usa --eq)
function hexParaRgb(hex) {
  const h = String(hex || "").replace("#", "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h)) return [225, 6, 0];
  const f = h.length === 3 ? h.split("").map(c => c + c).join("") : h;
  const n = parseInt(f, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// Mostra "Kimi Antonelli" em vez de "Andrea Kimi Antonelli"
function nomePiloto(piloto) {
  const nome = `${piloto.givenName} ${piloto.familyName}`;
  return nome === "Andrea Kimi Antonelli" ? "Kimi Antonelli" : nome;
}

// Retrato do piloto: tenta <driverId> e depois <apelido> (.webp/.png/.jpg) nas pastas de retratos
const semAcentos = txt => String(txt || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function fontesRetrato(p) {
  const apelido = semAcentos(p.nome).trim().split(/\s+/).pop().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const bases = [...new Set([p.id, apelido].filter(Boolean))];
  // procura em img/logos/pilotos/ e, se a pasta estiver ao lado de logos, também em img/pilotos/
  const pastas = ["img/logos/pilotos", "img/pilotos"];
  return pastas.flatMap(pasta => bases.flatMap(b => ["webp", "png", "jpg"].map(ext => `${pasta}/${encodeURIComponent(b)}.${ext}`)));
}
// chamada pelo onerror do <img>: passa à fonte seguinte e, se não houver mais, avisa na consola
window.proximoRetrato = img => {
  const fontes = (img.dataset.fontes || "").split("|").filter(Boolean);
  const i = Number(img.dataset.i || 0) + 1;
  if (i < fontes.length) { img.dataset.i = i; img.src = fontes[i]; return; }
  console.warn("Retrato não encontrado. Tentei:", fontes.join(", "));
  img.remove();
};

// ---------- Logótipo e foto do confronto de cada equipa ----------
// Logótipo (fundo transparente, para fundo escuro) em img/logos/equipas-logo/ e, se não existir, o antigo img/logos/<slug>.svg.
// Foto do confronto (opcional): img/logos/equipas-confronto/<slug>.(webp|png|jpg).
let logos = null, fotoUrl = null;
const carregarImagem = url => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
async function primeiraImagem(urls) {
  for (const u of urls) { const i = await carregarImagem(u); if (i) return { url: u, img: i }; }
  return null;
}
// Prepara o logótipo: (1) fundo branco opaco passa a transparente (preto/cinzento -> branco; coloridos mantêm as cores)
// e (2) só se cortar=true: corta as margens transparentes (usado apenas no painel do Confronto direto).
// Devolve um endereço de imagem novo ou null se não for preciso mudar nada.
function prepararLogo(img, cortar = true) {
  try {
    const nw = img.naturalWidth || 600, nh = img.naturalHeight || 300;
    const escala = Math.min(1, 900 / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * escala)), h = Math.max(1, Math.round(nh * escala));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), p = d.data;
    const px = (cx, cy) => { const i = (cy * w + cx) * 4; return [p[i], p[i + 1], p[i + 2], p[i + 3]]; };
    let alterado = false;

    const cantos = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
    if (cantos.every(([r, g, b, a]) => a > 240 && r > 235 && g > 235 && b > 235)) {
      let n = 0, sat = 0;
      for (let i = 0; i < p.length; i += 4) {
        const mx = Math.max(p[i], p[i + 1], p[i + 2]), mn = Math.min(p[i], p[i + 1], p[i + 2]);
        if (mn < 235) { n++; sat += mx ? (mx - mn) / mx : 0; }
      }
      const mono = n === 0 || sat / n < 0.2;
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], b = p[i + 2];
        if (mono) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          p[i] = p[i + 1] = p[i + 2] = 245; p[i + 3] = Math.round(255 - lum);
        } else {
          const mn = Math.min(r, g, b), a = 255 - mn;
          if (a < 2) { p[i + 3] = 0; continue; }
          p[i] = Math.min(255, Math.round((r - mn) * 255 / a));
          p[i + 1] = Math.min(255, Math.round((g - mn) * 255 / a));
          p[i + 2] = Math.min(255, Math.round((b - mn) * 255 / a));
          p[i + 3] = a;
        }
      }
      alterado = true;
    }

    if (!cortar) {                       // cabeçalho e marca de água: só se mexe no fundo branco, nunca no tamanho
      if (!alterado) return null;
      x.putImageData(d, 0, 0);
      return c.toDataURL("image/png");
    }

    // caixa que contém o logótipo: ignora pixéis quase transparentes e uns poucos pixéis soltos (ruído nas margens)
    const colunas = new Float64Array(w), linhas = new Float64Array(h);
    let massa = 0;
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const al = p[(yy * w + xx) * 4 + 3];
      if (al > 40) { colunas[xx] += al; linhas[yy] += al; massa += al; }
    }
    if (!massa) return null;
    const corte = massa * 0.004;
    const limites = arr => {
      let acc = 0, lo = 0, hi = arr.length - 1;
      for (let i = 0; i < arr.length; i++) { acc += arr[i]; if (acc >= corte) { lo = i; break; } }
      acc = 0;
      for (let i = arr.length - 1; i >= 0; i--) { acc += arr[i]; if (acc >= corte) { hi = i; break; } }
      return [lo, hi];
    };
    let [x0, x1] = limites(colunas), [y0, y1] = limites(linhas);
    const folga = Math.round(Math.max(w, h) * 0.015);
    x0 = Math.max(0, x0 - folga); y0 = Math.max(0, y0 - folga); x1 = Math.min(w - 1, x1 + folga); y1 = Math.min(h - 1, y1 + folga);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    if (!alterado && cw >= w * 0.94 && ch >= h * 0.94) return null;   // já ocupa quase tudo
    console.info(`[logótipo] margens cortadas: ${w}x${h} -> ${cw}x${ch}`);
    x.putImageData(d, 0, 0);
    const c2 = document.createElement("canvas"); c2.width = cw; c2.height = ch;
    c2.getContext("2d").drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
    return c2.toDataURL("image/png");
  } catch (e) { return null; }
}

// nomes alternativos usados nos ficheiros (ex.: racing-bulls -> racing-bull-1.png)
const NOMES_ALTERNATIVOS = { "racing-bulls": ["racing-bull"] };
const basesNome = slug => [slug, ...(NOMES_ALTERNATIVOS[slug] || [])];
// carrega todas as hipóteses ao mesmo tempo e devolve a primeira (pela ordem da lista) que existir
async function primeiraEmParalelo(urls) {
  const imagens = await Promise.all(urls.map(carregarImagem));
  const i = imagens.findIndex(Boolean);
  return i < 0 ? null : { url: urls[i], img: imagens[i] };
}
// Logótipo: aceita <nome>-logo, <nome>-1, <nome>1 e <nome> (em equipas-logo/) e <nome>-logo, <nome>-1, <nome>1 (em logos/)
async function resolverLogo(slug) {
  const bases = basesNome(slug), candidatos = [];
  for (const sufixo of ["-logo", "-1", "1", ""])
    for (const b of bases)
      for (const e of ["webp", "png", ...(sufixo === "-logo" || sufixo === "" ? ["svg"] : [])]) candidatos.push(`img/logos/equipas-logo/${b}${sufixo}.${e}`);
  for (const sufixo of ["-logo", "-1", "1"])
    for (const b of bases)
      for (const e of ["webp", "png"]) candidatos.push(`img/logos/${b}${sufixo}.${e}`);
  const achado = (await primeiraEmParalelo(candidatos)) || (await primeiraEmParalelo([`img/logos/${slug}.svg`]));
  if (!achado) return null;
  return {
    original: prepararLogo(achado.img, false) || achado.url,   // cabeçalho e marca de água: tamanho original do ficheiro
    confronto: prepararLogo(achado.img, true) || achado.url    // confronto direto: sem margens, a ocupar o quadrado
  };
}
// Foto do painel do confronto direto (opcional): img/logos/equipas-confronto/<nome>[-confronto|-1|1].(webp|png|jpg)
async function resolverFoto(slug) {
  const bases = basesNome(slug), candidatos = [];
  for (const sufixo of ["", "-confronto", "-1", "1"])
    for (const b of bases)
      for (const e of ["webp", "png", "jpg"]) candidatos.push(`img/logos/equipas-confronto/${b}${sufixo}.${e}`);
  const r = await primeiraEmParalelo(candidatos);
  return r ? r.url : null;
}
// aplica o logótipo/foto onde ele é usado: cabeçalho, marca de água da História e painel do confronto direto
function atualizarLogos() {
  if (!t) return;
  if (logos) {
    document.documentElement.style.setProperty("--logo", `url("${logos.original}")`);
    const caixa = $("logo");
    if (caixa) {
      caixa.innerHTML = `<img src="${logos.original}" alt="Logótipo ${esc(t.nome)}" draggable="false">`;
      const im = caixa.querySelector("img");
      // o aumento (logoScale) nunca deixa o logótipo passar de 260px de largura, para não invadir o traço do título
      const aplicarEscala = () => { const w = im.offsetWidth || 1; im.style.transform = "scale(" + Math.min(t.logoScale || 1, 260 / w) + ")"; };
      if (im.complete && im.naturalWidth) aplicarEscala(); else im.addEventListener("load", aplicarEscala);
    }
  }
  const v = $("h2h-visual");
  if (v) {
    if (fotoUrl) { v.classList.add("com-foto"); v.innerHTML = `<img class="foto" src="${fotoUrl}" alt="">`; }
    else if (logos) { v.innerHTML = `<img src="${logos.confronto}" alt="">`; }
  }
  ajustarNome();
}

// o nome nunca passa para cima do carro: reduz o tamanho da letra até caber à esquerda da imagem
function ajustarNome() {
  const h1 = $("nome"), car = $("carro");
  if (!h1 || !car) return;
  h1.style.fontSize = ""; h1.style.whiteSpace = "";
  if (window.innerWidth < 768 || getComputedStyle(car).display === "none") return;
  const base = parseFloat(getComputedStyle(h1).fontSize);
  const carro = car.getBoundingClientRect();
  const limite = carro.left + carro.width * (car.classList.contains("reserva") ? 0.1 : 0.16);
  const disponivel = limite - h1.getBoundingClientRect().left - 12;
  const largura = h1.getBoundingClientRect().width;
  if (disponivel > 0 && largura > disponivel) {
    const novo = Math.max(26, Math.floor(base * disponivel / largura));
    h1.style.fontSize = novo + "px";
    if (novo <= 26) { h1.style.whiteSpace = "normal"; h1.style.maxWidth = disponivel + "px"; }
  }
}
window.addEventListener("resize", ajustarNome);
if (document.fonts?.ready) document.fonts.ready.then(ajustarNome);

const slug = new URLSearchParams(location.search).get("equipa");
const t = EQUIPAS.find(e => e.slug === slug);

if (!t) {
  document.querySelector("main").innerHTML = '<p class="erro" style="padding:48px 0">Equipa não encontrada. <a href="equipas.html">Voltar às equipas</a></p>';
} else {
  const rgb = hexParaRgb(t.cor);
  const suave = rgb.map(v => Math.round(v + (255 - v) * 0.3));
  const raiz = document.documentElement.style;
  raiz.setProperty("--eq", `rgb(${rgb.join(",")})`);
  raiz.setProperty("--eq-rgb", rgb.join(","));
  raiz.setProperty("--eq-soft", `rgb(${suave.join(",")})`);
  const luminancia = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  raiz.setProperty("--eq-ink", luminancia > 0.62 ? "#0B0D10" : "#FFFFFF");   // texto legível sobre a cor da equipa
  raiz.setProperty("--logo", `url("img/logos/${t.slug}.svg")`);
  document.title = `${t.nome} · Pista Aberta`;
  $("nome").textContent = t.nome;
  const carro = $("carro");
  const imagemCarro = new Image();
  imagemCarro.alt = "";
  const tentativas = [t.heroCar || `img/logos/equipas-hero/${t.slug}.webp`, t.carro].filter(Boolean);
  let tentativa = 0;
  imagemCarro.onerror = () => {
    tentativa++;
    if (tentativa < tentativas.length) {
      carro.classList.add("reserva");            // imagem antiga (vista de cima): mostrada mais pequena
      if (t.carFlip) imagemCarro.style.transform = "scaleX(-1)";
      imagemCarro.src = tentativas[tentativa];
    } else {
      carro.style.display = "none";
    }
  };
  // a caixa ganha a proporção da imagem, para o carro aparecer inteiro
  imagemCarro.onload = () => { if (!carro.classList.contains("reserva")) carro.style.aspectRatio = `${imagemCarro.naturalWidth} / ${imagemCarro.naturalHeight}`; ajustarNome(); };
  imagemCarro.src = tentativas[0];
  carro.appendChild(imagemCarro);
  const slogan = t.slogan || SLOGANS[t.slug] || "";
  if (slogan) { $("slogan").textContent = slogan; $("slogan").hidden = false; }
  $("logo").textContent = iniciais(t.nome);
  Promise.all([resolverLogo(t.slug), resolverFoto(t.slug)]).then(([l, f]) => {
    logos = l; fotoUrl = f;
    console.info(`[${t.slug}] logótipo:`, l ? (l.original.startsWith("data:") ? "(fundo branco removido)" : l.original) : "não encontrado", "| foto do confronto:", f || "—");
    atualizarLogos();
  });
  $("historia").textContent = t.historia;

  $("identidade").innerHTML = `
    <div><span>Títulos de construtores</span><strong class="num">${val(t.titulos)}</strong></div>
    <div><span>Vitórias</span><strong class="num">${val(t.vitorias)}</strong></div>
    <div><span>Pole positions</span><strong class="num">${val(t.poles)}</strong></div>
    <div><span>Sede</span><strong>${esc(t.sede)}</strong></div>
    <div><span>Chefe de equipa</span><strong>${esc(t.chefe)}</strong></div>
    <div><span>Motor</span><strong>${esc(t.motor)}</strong></div>`;

  carregarDados();
}

async function pedir(url) {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error("erro " + resposta.status);
  const json = await resposta.json();
  return json.MRData;
}

async function pedirDadosEpoca() {
  const fontes = [`${API}/current`, `${API}/${EPOCA}`];
  const ids = idsConstrutor();
  let ultimoErro;

  for (const fonte of fontes) {
    try {
      const standings = await pedir(`${fonte}/driverStandings.json?limit=1000`);
      const tabela = standings.StandingsTable?.StandingsLists?.[0]?.DriverStandings || [];
      const pilotos = tabela.filter(item =>
        (item.Constructors || []).some(c => ids.includes(c.constructorId))
      );
      const driverIds = [...new Set(pilotos.map(item => item.Driver.driverId))];
      if (!driverIds.length) {
        ultimoErro = new Error("A classificação ainda não lista pilotos para esta equipa");
        continue;
      }

      const respostas = await Promise.all(driverIds.map(async id => {
        const [results, qualifying] = await Promise.all([
          pedir(`${fonte}/drivers/${encodeURIComponent(id)}/results.json?limit=100`),
          pedir(`${fonte}/drivers/${encodeURIComponent(id)}/qualifying.json?limit=100`)
        ]);
        return {
          corridas: results.RaceTable?.Races || [],
          qualificacoes: qualifying.RaceTable?.Races || []
        };
      }));

      const juntarCorridas = (listas, campo) => {
        const porRonda = new Map();
        listas.flat().forEach(corrida => {
          const ronda = corrida.round || `${corrida.date}|${corrida.raceName}`;
          const chave = `${corrida.season || EPOCA}:${ronda}`;
          if (!porRonda.has(chave)) porRonda.set(chave, { ...corrida, [campo]: [] });
          porRonda.get(chave)[campo].push(...(corrida[campo] || []));
        });
        return [...porRonda.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
      };

      return {
        tabela,
        corridas: juntarCorridas(respostas.map(r => r.corridas), "Results"),
        qualificacoes: juntarCorridas(respostas.map(r => r.qualificacoes), "QualifyingResults")
      };
    } catch (erro) {
      ultimoErro = erro;
    }
  }
  throw ultimoErro || new Error("Sem dados da época");
}

function idsConstrutor() {
  return t.apiId === "audi" ? ["sauber", "audi"] : [t.apiId];
}

function estatisticasEquipa(dados) {
  const ids = idsConstrutor();
  const pilotos = new Map();
  const obterPiloto = driver => {
    if (pilotos.has(driver.driverId) && !pilotos.get(driver.driverId).numero && driver.permanentNumber) pilotos.get(driver.driverId).numero = driver.permanentNumber;
    if (!pilotos.has(driver.driverId)) {
      pilotos.set(driver.driverId, {
        id: driver.driverId,
        nome: nomePiloto(driver),
        numero: driver.permanentNumber || null,
        pontosTabela: null,
        posTabela: null,
        vitorias: 0,
        melhorCorrida: null,
        melhorQuali: null,
        resultados: []
      });
    }
    return pilotos.get(driver.driverId);
  };

  dados.tabela.forEach(item => {
    const construtores = item.Constructors || [];
    if (construtores.some(c => ids.includes(c.constructorId))) {
      const p = obterPiloto(item.Driver);
      p.pontosTabela = Number(item.points) || 0;
      p.posTabela = item.position;
      p.vitorias = Number(item.wins) || 0;
    }
  });

  const corridasEquipa = dados.corridas.filter(corrida =>
    (corrida.Results || []).some(r => ids.includes(r.Constructor?.constructorId))
  );
  corridasEquipa.forEach(corrida => {
    (corrida.Results || []).filter(r => ids.includes(r.Constructor?.constructorId)).forEach(r => {
      const p = obterPiloto(r.Driver);
      const pos = posicaoNumerica(r);
      if (Number.isFinite(pos) && (p.melhorCorrida === null || pos < p.melhorCorrida)) p.melhorCorrida = pos;
      p.resultados.push({ corrida, resultado: r });
    });
  });

  const qualificacoesEquipa = dados.qualificacoes.filter(corrida =>
    (corrida.QualifyingResults || []).some(r => ids.includes(r.Constructor?.constructorId))
  );
  qualificacoesEquipa.forEach(corrida => {
    (corrida.QualifyingResults || []).filter(r => ids.includes(r.Constructor?.constructorId)).forEach(r => {
      const p = obterPiloto(r.Driver);
      const pos = posicaoNumerica(r);
      if (Number.isFinite(pos) && (p.melhorQuali === null || pos < p.melhorQuali)) p.melhorQuali = pos;
    });
  });

  pilotos.forEach(p => {
    const pontosCorrida = p.resultados.reduce((total, item) => total + (Number(item.resultado.points) || 0), 0);
    p.pontos = p.pontosTabela === null ? pontosCorrida : p.pontosTabela;
  });

  const porPontos = [...pilotos.values()].sort((a, b) => b.pontos - a.pontos);
  if (porPontos.length) return porPontos.slice(0, 2);

  return t.pilotos.slice(0, 2).map(nome => ({
    id: null,
    nome,
    pontos: 0,
    posTabela: null,
    vitorias: 0,
    melhorCorrida: null,
    melhorQuali: null,
    resultados: []
  }));
}

function renderizarPilotos(pilotos) {
  $("pilotos").innerHTML = pilotos.map(p => {
    const ultimos = p.resultados
      .sort((a, b) => String(a.corrida.date).localeCompare(String(b.corrida.date)))
      .slice(-5);
    const chipsCorridas = ultimos.map(({ corrida, resultado }) => {
      const pos = posicaoNumerica(resultado);
      const texto = Number.isFinite(pos) ? `P${pos}` : "DNF";
      const nome = String(corrida.raceName || corrida.Circuit?.circuitName || "").replace("Grand Prix", "GP");
      return `<div class="chip ${Number(resultado.points) > 0 ? "pts-sim" : ""}"><b>${texto}</b>${esc(nome)}</div>`;
    }).join("");

    const fontes = fontesRetrato(p);
    const retrato = fontes.length
      ? `<img class="retrato" src="${fontes[0]}" data-fontes="${fontes.join("|")}" data-i="0" alt="${esc(p.nome)}" onerror="proximoRetrato(this)">`
      : "";
    return `<div class="piloto">
      ${retrato}
      <div class="piloto-corpo">
      <div class="piloto-nome">
        ${p.numero ? `<span class="numero" title="Número do piloto">${esc(p.numero)}</span>` : ""}
        <h3>${esc(p.nome)}</h3>
      </div>
      <div class="sub">${p.posTabela ? `${esc(p.posTabela)}.º no campeonato · ` : ""}${p.pontos} pts · ${p.vitorias} vitória(s)</div>
      <div class="chips">
        <div class="chip"><b>${p.pontos}</b>Pontos na época</div>
        <div class="chip"><b>${p.melhorCorrida === null ? "—" : `P${p.melhorCorrida}`}</b>Melhor corrida</div>
        ${chipsCorridas || '<div class="chip"><b>—</b>Sem corridas</div>'}
      </div>
      </div>
    </div>`;
  }).join("");
}

function renderizarH2H(pilotos, dados) {
  const [A, B] = pilotos;
  const qualificacoes = dados?.qualificacoes || [];
  let qa = 0, qb = 0;

  qualificacoes.forEach(corrida => {
    const resultados = corrida.QualifyingResults || [];
    const ra = resultados.find(r => r.Driver.driverId === A.id);
    const rb = resultados.find(r => r.Driver.driverId === B.id);
    if (!ra || !rb) return;
    const pa = posicaoNumerica(ra), pb = posicaoNumerica(rb);
    if (!Number.isFinite(pa) || !Number.isFinite(pb) || pa === pb) return;
    if (pa < pb) qa++;
    else qb++;
  });

  const linha = (titulo, textoA, textoB, scoreA, scoreB) => {
    const total = scoreA + scoreB;
    const larguraA = total ? (scoreA / total) * 100 : 50;
    const larguraB = total ? (scoreB / total) * 100 : 50;
    return `<div class="h2h-linha">
      <div class="titulo"><b>${textoA}</b><span>${titulo}</span><b>${textoB}</b></div>
      <div class="barra"><div class="a" style="width:${larguraA}%"></div><div class="b" style="width:${larguraB}%"></div></div>
    </div>`;
  };
  const melhor = p => p.melhorCorrida === null ? "—" : `P${p.melhorCorrida}`;
  const scoreMelhor = p => p.melhorCorrida === null ? 0 : 1 / p.melhorCorrida;
  const nota = dados ? `Época ${EPOCA}. Qualificação: vezes em que cada piloto ficou à frente do colega.` : `Época ${EPOCA}. Sem dados da API; plantel local apresentado sem resultados.`;

  $("h2h").innerHTML = `
    <div class="h2h-grid">
      <div class="h2h-logo" id="h2h-visual" aria-hidden="true"></div>
      <div class="h2h-corpo">
        <div class="h2h-nomes"><span class="eq">${esc(A.nome)}</span><span>${esc(B.nome)}</span></div>
        ${linha("Pontos", A.pontos, B.pontos, A.pontos, B.pontos)}
        ${linha("Melhores posições em corrida", melhor(A), melhor(B), scoreMelhor(A), scoreMelhor(B))}
        ${linha("Qualificação (vezes à frente)", qa, qb, qa, qb)}
        <div class="nota">${nota}</div>
      </div>
    </div>`;
  atualizarLogos();
}

async function carregarDados() {
  $("pilotos").innerHTML = t.pilotos.map(nome => `<div class="piloto"><h3>${esc(nome)}</h3><div class="sub">A carregar resultados…</div></div>`).join("");
  let dados = null;
  try {
    dados = await pedirDadosEpoca();
  } catch (erro) {
    console.warn("Não foi possível carregar resultados da época; a usar o plantel local.", erro);
  }

  const pilotos = estatisticasEquipa(dados || { tabela: [], corridas: [], qualificacoes: [] });
  renderizarPilotos(pilotos);
  renderizarH2H(pilotos, dados);
}

