const API = "https://" + "api.jolpi.ca" + "/ergast/f1/current";

let dadosPilotos = [];
let dadosEquipas = [];
let tipoAtual = "pilotos";   // "pilotos" ou "equipas"
let ordemAtual = "pontos";   // "pontos", "podios", "dnfs", "vitorias"

const MEDALHAS = ["🥇", "🥈", "🥉"];   // 1.º, 2.º e 3.º lugar

// Mostra "Kimi Antonelli" em vez de "Andrea Kimi Antonelli"
function nomePiloto(piloto) {
  const nome = `${piloto.givenName} ${piloto.familyName}`;
  return nome === "Andrea Kimi Antonelli" ? "Kimi Antonelli" : nome;
}

const esperar = ms => new Promise(res => setTimeout(res, ms));

async function pedir(url) {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const r = await fetch(url);
    if (r.status === 429) {
      await esperar(1500);
      continue;
    }
    if (!r.ok) throw new Error("Erro " + r.status + " ao carregar dados.");
    const json = await r.json();
    return json.MRData;
  }
  throw new Error("Limite de pedidos excedido na API.");
}

async function pedirTodosResultados() {
  const primeiraPagina = await pedir(`${API}/results.json?limit=100&offset=0`);
  const total = Number(primeiraPagina.total) || 0;
  const todasCorridas = [...(primeiraPagina.RaceTable.Races || [])];

  for (let offset = 100; offset < total; offset += 100) {
    await esperar(350);
    const pagina = await pedir(`${API}/results.json?limit=100&offset=${offset}`);
    todasCorridas.push(...(pagina.RaceTable.Races || []));
  }

  return todasCorridas;
}

function infoEquipa(constructorId, nomeApi) {
  if (typeof EQUIPAS !== "undefined" && Array.isArray(EQUIPAS)) {
    const enc = EQUIPAS.find(e => e.apiId === constructorId || e.id === constructorId);
    if (enc) {
      return {
        nome: enc.nome || nomeApi,
        cor: enc.cor || "#E10600"
      };
    }
  }
  return { nome: nomeApi, cor: "#E10600" };
}

function ehDNF(status) {
  if (!status) return false;
  if (status === "Finished") return false;
  if (status.startsWith("+")) return false;
  return true;
}

async function iniciar() {
  const corpo = document.getElementById("tabelaCorpo");
  try {
    const cache = sessionStorage.getItem("f1_resultados_cache_v2");
    const cacheTempo = Number(sessionStorage.getItem("f1_resultados_tempo_v2") || 0);

    if (cache && Date.now() - cacheTempo < 10 * 60 * 1000) {
      const guardado = JSON.parse(cache);
      if (guardado.pilotos && guardado.pilotos.length > 0) {
        dadosPilotos = guardado.pilotos;
        dadosEquipas = guardado.equipas;
        renderizarTabela();
        return;
      }
    }

    const drvData = await pedir(`${API}/driverStandings.json`);
    await esperar(350);
    const conData = await pedir(`${API}/constructorStandings.json`);
    await esperar(350);
    const corridas = await pedirTodosResultados();

    const [primeiraListaPilotos] = drvData.StandingsTable.StandingsLists || [];
    const [primeiraListaEquipas] = conData.StandingsTable.StandingsLists || [];

    const listaPilotos = primeiraListaPilotos?.DriverStandings || [];
    const listaEquipas = primeiraListaEquipas?.ConstructorStandings || [];

    const statsPiloto = {};
    const statsEquipa = {};

    corridas.forEach(corrida => {
      (corrida.Results || []).forEach(res => {
        const dId = res.Driver.driverId;
        const cId = res.Constructor.constructorId;
        const pos = Number(res.position);
        const podio = pos >= 1 && pos <= 3 ? 1 : 0;
        const dnf = ehDNF(res.status) ? 1 : 0;

        if (!statsPiloto[dId]) statsPiloto[dId] = { podios: 0, dnfs: 0 };
        statsPiloto[dId].podios += podio;
        statsPiloto[dId].dnfs += dnf;

        if (!statsEquipa[cId]) statsEquipa[cId] = { podios: 0, dnfs: 0 };
        statsEquipa[cId].podios += podio;
        statsEquipa[cId].dnfs += dnf;
      });
    });

    dadosPilotos = listaPilotos.map(item => {
      const dId = item.Driver.driverId;
      const cons = item.Constructors?.at(-1);
      const eqInfo = infoEquipa(cons?.constructorId, cons?.name || "");
      const st = statsPiloto[dId] || { podios: 0, dnfs: 0 };

      return {
        posOficial: Number(item.position),
        nome: nomePiloto(item.Driver),
        subtexto: eqInfo.nome,
        cor: eqInfo.cor,
        pontos: Number(item.points),
        vitorias: Number(item.wins),
        podios: st.podios,
        dnfs: st.dnfs
      };
    });

    dadosEquipas = listaEquipas.map(item => {
      const cId = item.Constructor.constructorId;
      const eqInfo = infoEquipa(cId, item.Constructor.name);
      const st = statsEquipa[cId] || { podios: 0, dnfs: 0 };

      return {
        posOficial: Number(item.position),
        nome: eqInfo.nome,
        subtexto: item.Constructor.nationality || "",
        cor: eqInfo.cor,
        pontos: Number(item.points),
        vitorias: Number(item.wins),
        podios: st.podios,
        dnfs: st.dnfs
      };
    });

    if (dadosPilotos.length > 0) {
      sessionStorage.setItem("f1_resultados_cache_v2", JSON.stringify({
        pilotos: dadosPilotos,
        equipas: dadosEquipas
      }));
      sessionStorage.setItem("f1_resultados_tempo_v2", String(Date.now()));
    }

    renderizarTabela();
  } catch (erro) {
    console.error(erro);
    corpo.innerHTML = `<tr><td colspan="6" class="estado-msg">${erro.message}</td></tr>`;
  }
}

function renderizarTabela() {
  const corpo = document.getElementById("tabelaCorpo");
  const colNome = document.getElementById("colNome");
  colNome.textContent = tipoAtual === "pilotos" ? "Piloto" : "Equipa";

  const base = tipoAtual === "pilotos" ? [...dadosPilotos] : [...dadosEquipas];

  base.sort((a, b) => {
    if (b[ordemAtual] !== a[ordemAtual]) {
      return b[ordemAtual] - a[ordemAtual];
    }
    return b.pontos - a.pontos;
  });

  if (!base.length) {
    corpo.innerHTML = `<tr><td colspan="6" class="estado-msg">Sem dados disponíveis para esta temporada.</td></tr>`;
    return;
  }

  corpo.innerHTML = base.map((linha, idx) => `
    <tr class="${idx < 3 ? "top" + (idx + 1) : ""}">
      <td class="pos">${idx < 3 ? `<span class="medalha" role="img" aria-label="${idx + 1}.º lugar">${MEDALHAS[idx]}</span>` : idx + 1}</td>
      <td>
        <span class="barra-cor" style="background:${linha.cor}"></span>
        <strong>${linha.nome}</strong>
        ${linha.subtexto ? `<span class="equipa-sub">${linha.subtexto}</span>` : ""}
      </td>
      <td class="${ordemAtual === "pontos" ? "destaque-col" : ""}">${linha.pontos}</td>
      <td class="${ordemAtual === "vitorias" ? "destaque-col" : ""}">${linha.vitorias}</td>
      <td class="${ordemAtual === "podios" ? "destaque-col" : ""}">${linha.podios}</td>
      <td class="${ordemAtual === "dnfs" ? "destaque-col" : ""}">${linha.dnfs}</td>
    </tr>
  `).join("");
}

document.querySelectorAll(".btn-tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".btn-tab").forEach(b => b.classList.remove("ativo"));
    btn.classList.add("ativo");
    tipoAtual = btn.dataset.tipo;
    renderizarTabela();
  });
});

document.querySelectorAll(".btn-sort").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".btn-sort").forEach(b => b.classList.remove("ativo"));
    btn.classList.add("ativo");
    ordemAtual = btn.dataset.sort;
    renderizarTabela();
  });
});

iniciar();

// menu: transparente no topo; com fundo escuro e desfoque depois de fazer scroll
(function () {
  const atualizarMenu = () => document.querySelector("header.nav")?.classList.toggle("rolou", window.scrollY > 8);
  atualizarMenu();
  window.addEventListener("scroll", atualizarMenu, { passive: true });
})();
