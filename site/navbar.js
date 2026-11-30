(function () {
  var links = [
    { label: "Próxima", href: "index.html#proxima", page: "index.html" },
    { label: "Calendário", href: "calendario.html", page: "calendario.html" },
    { label: "Equipas", href: "equipas.html", page: "equipas.html" },
    { label: "Resultados", href: "resultados.html", page: "resultados.html" },
    { label: "Notícias", href: "noticias.html", page: "noticias.html" },
    { label: "LIVE", href: "live.html", page: "live.html", button: true }
  ];
  var header = document.querySelector("header.nav");

  if (!header) {
    return;
  }

  var style = document.createElement("style");
  style.textContent =
    ".nav{position:sticky;top:0;z-index:20;background:rgba(11,13,16,.82);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}" +
    ".nav .wrap{display:flex;align-items:center;justify-content:space-between;height:60px;gap:14px}" +
    ".nav .logo{flex:none;font-size:21px;display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none;white-space:nowrap}" +
    ".nav .logo i{display:inline-block;width:26px;height:14px;background:var(--team);transform:skewX(-24deg)}" +
    ".nav ul{display:flex;align-items:center;gap:26px;list-style:none;margin:0;padding:0;min-width:0;overflow-x:auto}" +
    ".nav a.l{display:inline-flex;align-items:center;min-height:36px;color:var(--muted);text-decoration:none;font-size:14px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;white-space:nowrap}" +
    ".nav a.l:hover,.nav a.l:focus-visible,.nav a.l.ativo{color:var(--ink)}" +
    ".nav a.l.live{padding:0 12px;background:var(--team);color:#fff;font-weight:800;clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)}" +
    ".nav a.l.live:hover,.nav a.l.live:focus-visible{color:#fff;filter:brightness(1.12)}" +
    "body.pag-equipa .nav{background:color-mix(in srgb,var(--team) 14%,rgba(11,13,16,.88))}" +
    "@media(max-width:700px){.nav .wrap{gap:14px}.nav ul{gap:14px;scrollbar-width:none}.nav ul::-webkit-scrollbar{display:none}.nav a.l{font-size:12px}.nav .logo{font-size:18px}}";
  document.head.appendChild(style);

  var wrap = document.createElement("div");
  wrap.className = "wrap";

  var logo = document.createElement("a");
  logo.className = "logo disp";
  logo.href = "index.html#proxima";
  var mark = document.createElement("i");
  mark.setAttribute("aria-hidden", "true");
  logo.appendChild(mark);
  logo.appendChild(document.createTextNode("Pista Aberta"));
  wrap.appendChild(logo);

  var menu = document.createElement("ul");
  var currentPage = window.location.pathname.split("/").pop().toLowerCase() || "index.html";
  if (currentPage === "equipa.html") {
    currentPage = "equipas.html";
  }

  links.forEach(function (item) {
    var entry = document.createElement("li");
    var link = document.createElement("a");
    link.className = "l" + (item.button ? " live" : "");
    link.href = item.href;
    link.textContent = item.label;

    if (item.page === currentPage) {
      link.classList.add("ativo");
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
})();
