/* =====================================================================
   MENU "PISTA ABERTA" — único sítio onde o menu é definido.
   Todas as páginas só precisam de:  <header class="nav"></header>  e  <script src="navbar.js"></script>
   Usa classes próprias (pa-*) e regras fortes, para nenhum CSS de página o poder alterar.
   ===================================================================== */
(function () {
  var links = [
    { label: "Próxima", href: "index.html#proxima", page: "index.html" },
    { label: "Calendário", href: "calendario.html", page: "calendario.html" },
    { label: "Equipas", href: "equipas.html", page: "equipas.html" },
    { label: "Resultados", href: "resultados.html", page: "resultados.html" },
    /* { label: "JOGO", href: "jogo.html", page: "jogo.html" },  -- escondido: projeto em standby */
    { label: "Quizz", href: "quizz.html", page: "quizz.html" },
    { label: "Notícias", href: "noticias.html", page: "noticias.html" },
    { label: "Replay", href: "live.html", page: "live.html", button: true }
  ];
  var header = document.querySelector("header.nav");

  if (!header) {
    return;
  }
  header.classList.add("pa-nav");

  /* fonte do menu (a mesma do resto do site); só é carregada se a página ainda não a tiver */
  if (!document.querySelector('link[href*="family=Archivo"]')) {
    var font = document.createElement("link");
    font.rel = "stylesheet";
    font.href = "https://fonts.googleapis.com/css2?family=Archivo:ital,wdth,wght@0,62..125,100..900;1,62..125,100..900&display=swap";
    document.head.appendChild(font);
  }

  var P = "header.pa-nav";
  var style = document.createElement("style");
  style.textContent = [
    /* barra: transparente no topo, fundo escuro com blur ao fazer scroll */
    P + "{position:sticky!important;top:0;z-index:20;display:block!important;margin:0!important;padding:0!important;background:transparent!important;border-bottom:1px solid rgba(255,255,255,.05)!important;box-shadow:none!important;font-family:'Archivo','Inter',system-ui,sans-serif;transition:background-color .25s,border-color .25s}",
    P + ".nav-scrolled{background:linear-gradient(180deg,rgba(8,9,13,.9),rgba(8,9,13,.76))!important;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border-bottom-color:rgba(255,255,255,.1)!important}",
    P + " .pa-wrap{display:flex;align-items:center;justify-content:space-between;box-sizing:border-box;height:62px;gap:14px;width:calc(100% - 48px);max-width:none;margin:0 auto;padding:0 0 0 7px}",
    "@media(min-width:1100px){" + P + " .pa-wrap{width:min(1480px,75vw);padding:0 16px 0 7px}}",
    /* logótipo */
    P + " .pa-logo{flex:none;display:flex;align-items:center;text-decoration:none}",
    P + " .pa-logo img{display:block;height:46px;width:auto}",
    /* ligações */
    P + " .pa-menu{display:flex;align-items:center;gap:26px;list-style:none;margin:0;padding:0;min-width:0;overflow-x:auto}",
    P + " .pa-menu li{margin:0;padding:0;list-style:none}",
    P + " .pa-link{position:relative;display:inline-flex;align-items:center;min-height:36px;margin:0;padding:0;border:0;background:none;color:rgba(255,255,255,.82);text-decoration:none;font-size:13px;font-style:italic;font-weight:700;font-stretch:90%;text-transform:uppercase;letter-spacing:.02em;white-space:nowrap}",
    P + " .pa-link:hover," + P + " .pa-link:focus-visible," + P + " .pa-link.pa-active{color:#fff}",
    /* página atual: branco, mais grosso e com sublinhado vermelho */
    P + " .pa-link.pa-active{font-weight:800}",
    P + " .pa-link.pa-active::after{content:'';position:absolute;left:0;right:0;bottom:2px;height:2px;border-radius:2px;background:#ff3b30;box-shadow:0 0 8px rgba(255,59,48,.85)}",
    /* botão LIVE */
    P + " .pa-link.pa-live{min-height:30px;margin-left:4px;padding:0 15px;border-radius:7px;background:linear-gradient(180deg,#ff3b30,#c40d05);color:#fff;font-style:normal;font-size:12px;font-weight:800;transform:skewX(-12deg);box-shadow:0 0 16px rgba(225,6,0,.55)}",
    P + " .pa-link.pa-live::after{display:none}",
    P + " .pa-link.pa-live:hover," + P + " .pa-link.pa-live:focus-visible{filter:brightness(1.12)}",
    P + " .pa-link.pa-live.pa-active{box-shadow:0 0 0 2px rgba(255,255,255,.7),0 0 22px rgba(255,59,48,.9)}",
    "body.home-page " + P + " li:has(> a[href=\"jogo.html\"]){display:none}",
    "@media(min-width:701px){" + P + " .pa-menu{overflow:visible}}",
    "@media(max-width:700px){" + P + " .pa-wrap{gap:14px}" + P + " .pa-menu{gap:14px;scrollbar-width:none}" + P + " .pa-menu::-webkit-scrollbar{display:none}" + P + " .pa-link{font-size:12px}" + P + " .pa-logo img{height:38px}}"
  ].join("\n");
  document.head.appendChild(style);

  var wrap = document.createElement("div");
  wrap.className = "pa-wrap";

  var logo = document.createElement("a");
  logo.className = "pa-logo";
  logo.href = "index.html#proxima";
  logo.setAttribute("aria-label", "Pista Aberta");
  var mark = document.createElement("img");
  mark.src = "img/logos/logo.png";
  mark.alt = "Pista Aberta";
  logo.appendChild(mark);
  wrap.appendChild(logo);

  var menu = document.createElement("ul");
  menu.className = "pa-menu";
  var currentPage = window.location.pathname.split("/").pop().toLowerCase() || "index.html";
  if (currentPage.indexOf(".") === -1) {
    currentPage += ".html";
  }
  if (currentPage === "equipa.html") {
    currentPage = "equipas.html";
  }

  links.forEach(function (item) {
    var entry = document.createElement("li");
    var link = document.createElement("a");
    link.className = "pa-link" + (item.button ? " pa-live" : "");
    link.href = item.href;
    link.textContent = item.label;

    if (item.page === currentPage) {
      link.classList.add("pa-active");
      link.setAttribute("aria-current", "page");
    }

    entry.appendChild(link);
    menu.appendChild(entry);
  });

  wrap.appendChild(menu);
  if (document.body.classList.contains("live-hud-page") && !document.getElementById("race-drawer-toggle")) {
    var raceDrawerToggle = document.createElement("button");
    raceDrawerToggle.className = "race-drawer-toggle";
    raceDrawerToggle.id = "race-drawer-toggle";
    raceDrawerToggle.type = "button";
    raceDrawerToggle.setAttribute("aria-controls", "race-drawer");
    raceDrawerToggle.setAttribute("aria-expanded", "false");
    raceDrawerToggle.textContent = "☰ Corridas";
    wrap.appendChild(raceDrawerToggle);
  }
  header.replaceChildren(wrap);

  /* No topo da página o menu é transparente; ao deslizar ganha fundo para se ler bem */
  function onScroll() { header.classList.toggle("nav-scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
})();
