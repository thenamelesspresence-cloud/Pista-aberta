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

const slug = new URLSearchParams(location.search).get("equipa");
const t = EQUIPAS.find(e => e.slug === slug);

if (!t) {
  document.querySelector("main").innerHTML = '<p class="erro" style="padding:48px 0">Equipa não encontrada. <a href="equipas.html">Voltar às equipas</a></p>';
} else {
  document.documentElement.style.setProperty("--team", t.cor);
  document.title = `${t.nome} · Pista Aberta`;
  $("nome").textContent = t.nome;
  const carro = $("carro");
  const imagemCarro = new Image();
  imagemCarro.alt = `Monolugar ${t.nome}`;
  if (t.carFlip) imagemCarro.style.transform = "scaleX(-1)";
  imagemCarro.onerror = () => { carro.style.display = "none"; };
  imagemCarro.src = t.carro;
  carro.appendChild(imagemCarro);
  $("logo").innerHTML = `<img src="img/logos/${esc(t.slug)}.svg" alt="Logótipo ${esc(t.nome)}"
      onerror="this.replaceWith(document.createTextNode('${iniciais(t.nome)}'))">`;
  $("logo").querySelector("img").style.transform = "scale(" + (t.logoScale || 1) + ")";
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
    if (!pilotos.has(driver.driverId)) {
      pilotos.set(driver.driverId, {
        id: driver.driverId,
        nome: `${driver.givenName} ${driver.familyName}`,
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

    return `<div class="piloto">
      <h3>${esc(p.nome)}</h3>
      <div class="sub">${p.posTabela ? `${esc(p.posTabela)}.º no campeonato · ` : ""}${p.pontos} pts · ${p.vitorias} vitória(s)</div>
      <div class="chips">
        <div class="chip"><b>${p.pontos}</b>Pontos na época</div>
        <div class="chip"><b>${p.melhorCorrida === null ? "—" : `P${p.melhorCorrida}`}</b>Melhor corrida</div>
        ${chipsCorridas || '<div class="chip"><b>—</b>Sem corridas</div>'}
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
    <div class="h2h-nomes"><span style="color:var(--team)">${esc(A.nome)}</span><span>${esc(B.nome)}</span></div>
    ${linha("Pontos", A.pontos, B.pontos, A.pontos, B.pontos)}
    ${linha("Melhores posições em corrida", melhor(A), melhor(B), scoreMelhor(A), scoreMelhor(B))}
    ${linha("Qualificação (vezes à frente)", qa, qb, qa, qb)}
    <div class="nota">${nota}</div>`;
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
