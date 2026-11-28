(function() {
  var STORAGE_KEY = "pista-aberta-news-v1";
  var MAX_NEWS = 200;
  var archive = [];
  var filter = "todos";
  var selectedIndex = -1;
  var focusReturn = null;
  var grid = document.getElementById("telemetry-grid");
  var overlay = document.getElementById("monitor-overlay");
  var panel = document.querySelector(".monitor-panel");
  var visual = document.getElementById("monitor-visual");
  var message = document.getElementById("feed-message");
  var syncStatus = document.getElementById("sync-status");

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function textValue() {
    for (var i = 0; i < arguments.length; i++) {
      if (typeof arguments[i] === "string" && arguments[i].trim()) return arguments[i].trim();
      if (typeof arguments[i] === "number" && isFinite(arguments[i])) return arguments[i];
    }
    return "";
  }

  function plainText(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    var parsed = new DOMParser().parseFromString(value, "text/html");
    return (parsed.body.textContent || "").replace(/\s+/g, " ").trim();
  }

  function getVideoId(item, link) {
    var candidate = textValue(item.videoId);
    var fromLink = String(link || "").match(/(?:[?&]v=|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{11})/i);
    candidate = candidate || (fromLink ? fromLink[1] : "");
    return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : "";
  }

  function dateValue(value, source) {
    var raw = textValue(value);
    if (raw) {
      var partialDate = typeof raw === "string" && raw.match(/^(\d{1,2})\/(\d{1,2})$/);
      if (partialDate) return partialDate[1].padStart(2, "0") + "/" + partialDate[2].padStart(2, "0");
      var date = new Date(raw);
      if (!isNaN(date.getTime())) return date.toISOString();
    }
    var match = String(source || "").match(/(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/);
    return match ? match[1] : "";
  }

  function formatDate(value) {
    if (!value) return "DATA N/D";
    var partial = String(value).match(/^(\d{1,2})\/(\d{1,2})$/);
    if (partial) return partial[1].padStart(2, "0") + "/" + partial[2].padStart(2, "0");
    var date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("pt-PT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Europe/Lisbon"
    }).format(date);
  }

  function normalize(raw) {
    if (!raw || typeof raw !== "object") return null;
    var link = textValue(raw.link, raw.u, raw.url);
    var title = textValue(raw.title, raw.t);
    if (!/^https?:\/\//i.test(link) || !title) return null;

    var source = textValue(raw.source, raw.nome, raw.s) || "FONTE RSS";
    var embeddedDate = source.match(/^(.*?)\s*[·|]\s*(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)$/);
    if (embeddedDate) source = embeddedDate[1].trim();

    var videoId = getVideoId(raw, link);
    var image = textValue(raw.image, raw.imagem, raw.thumbnail, raw.thumb);
    if (typeof image !== "string") image = "";
    if (image.indexOf("//") === 0) image = "https:" + image;
    if (!/^https:\/\//i.test(image)) image = "";

    return {
      link: link,
      title: title,
      source: source,
      date: dateValue(textValue(raw.date, raw.publishedAt, raw.pubDate, raw.d), embeddedDate ? embeddedDate[2] : textValue(raw.s, raw.source)),
      summary: plainText(textValue(raw.summary, raw.resumo, raw.description, raw.contentSnippet, raw.content, raw.descriptionText)),
      image: image,
      tipo: raw.tipo === "video" || videoId ? "video" : "noticia",
      videoId: videoId
    };
  }

  function readArchive() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return [];
      var parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error("Formato de arquivo local inválido.");
      return parsed.map(normalize).filter(Boolean).slice(0, MAX_NEWS);
    } catch (error) {
      message.textContent = "ERRO DE ARQUIVO LOCAL: " + error.message;
      return [];
    }
  }

  function mergeNews(feed, saved) {
    var oldByLink = Object.create(null);
    saved.forEach(function(item) {
      oldByLink[item.link] = item;
    });

    var merged = [];
    feed.forEach(function(raw) {
      var incoming = normalize(raw);
      if (!incoming) return;
      var old = oldByLink[incoming.link];
      if (old) {
        incoming.summary = incoming.summary || old.summary;
        incoming.date = incoming.date || old.date;
        incoming.source = incoming.source || old.source;
        incoming.image = incoming.image || old.image;
        incoming.videoId = incoming.videoId || old.videoId;
        if (old.tipo === "video") incoming.tipo = "video";
        delete oldByLink[incoming.link];
      }
      merged.push(incoming);
    });

    saved.forEach(function(item) {
      if (oldByLink[item.link]) merged.push(item);
    });
    return merged.slice(0, MAX_NEWS);
  }

  function code(index) {
    return "#" + String(index + 1).padStart(3, "0");
  }

  function metadata(item) {
    return item.source + " · " + formatDate(item.date);
  }

  function matchesFilter(item) {
    return filter === "todos" || item.tipo === filter;
  }

  function filteredIndices() {
    var result = [];
    archive.forEach(function(item, index) {
      if (matchesFilter(item)) result.push(index);
    });
    return result;
  }

  function fallbackGraphic(item) {
    var title = item.title || "";
    var theme = {
      color: "#E10600",
      team: "RACE CONTROL",
      mark: "F1",
      pilot: "TELEMETRIA",
      variant: "telemetry"
    };

    if (/McLaren|Norris|Piastri/i.test(title)) {
      theme = {
        color: "#FF8000",
        team: "McLAREN",
        mark: "MCL",
        pilot: /Norris/i.test(title) ? "LN" : /Piastri/i.test(title) ? "OP" : "F1",
        variant: "mclaren"
      };
    } else if (/Red Bull|Verstappen|Perez|Tsunoda/i.test(title)) {
      theme = {
        color: "#3671C6",
        team: "RED BULL RACING",
        mark: "RB",
        pilot: /Verstappen/i.test(title) ? "MV" : /Perez/i.test(title) ? "SP" : /Tsunoda/i.test(title) ? "YT" : "F1",
        variant: "redbull"
      };
    } else if (/Mercedes|Russell|Antonelli|Wolff/i.test(title)) {
      theme = {
        color: "#00D2BE",
        team: "MERCEDES-AMG",
        mark: "AMG",
        pilot: /Russell/i.test(title) ? "GR" : /Antonelli/i.test(title) ? "KA" : /Wolff/i.test(title) ? "TW" : "F1",
        variant: "mercedes"
      };
    }

    var art = el("span", "telemetry-fallback " + theme.variant);
    art.style.setProperty("--fallback-color", theme.color);
    art.setAttribute("role", "img");
    art.setAttribute("aria-label", theme.team + " telemetry artwork for " + title);
    art.appendChild(el("span", "fallback-topline", "PIT WALL // SIGNAL IMAGE N/A"));
    art.appendChild(el("span", "fallback-mark", theme.mark));
    art.appendChild(el("span", "fallback-pilot", theme.pilot));
    art.appendChild(el("span", "fallback-brand", theme.team));
    art.appendChild(el("span", "fallback-bottomline", "F1 TELEMETRY  ·  " + code(archive.indexOf(item))));
    return art;
  }

  function addImage(container, item, alt) {
    if (!item.image) {
      container.appendChild(fallbackGraphic(item));
      return;
    }
    var image = document.createElement("img");
    image.src = item.image;
    image.alt = alt;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", function() {
      if (image.parentNode) image.parentNode.replaceChild(fallbackGraphic(item), image);
    }, { once: true });
    container.appendChild(image);
  }

  function makeCard(item, index) {
    var card = el("button", "telemetry-card");
    card.type = "button";
    card.setAttribute("aria-label", "Abrir registo " + code(index) + ": " + item.title);

    var thumb = el("span", "telemetry-thumb");
    addImage(thumb, item, item.title);
    thumb.appendChild(el("span", "telemetry-kind" + (item.tipo === "video" ? " video" : ""), item.tipo === "video" ? "VÍDEO F1" : "NOTÍCIA"));

    var body = el("span", "telemetry-card-body");
    var top = el("span", "telemetry-card-top");
    top.appendChild(el("span", "telemetry-code", "REG. " + code(index)));
    top.appendChild(el("span", "telemetry-date", formatDate(item.date)));
    body.appendChild(top);
    body.appendChild(el("span", "telemetry-card-title", item.title));
    var meta = el("span", "telemetry-card-meta");
    meta.appendChild(el("span", "telemetry-source", item.source));
    meta.appendChild(el("span", "telemetry-open-mark", "↗"));
    body.appendChild(meta);
    card.appendChild(thumb);
    card.appendChild(body);
    card.addEventListener("click", function() {
      openMonitor(index, card);
    });
    return card;
  }

  function renderFeed() {
    var indices = filteredIndices();
    grid.textContent = "";
    indices.forEach(function(index) {
      grid.appendChild(makeCard(archive[index], index));
    });

    document.getElementById("archive-count").textContent =
      String(archive.length).padStart(3, "0") + " / " + MAX_NEWS + " REGISTOS EM ARQUIVO";
    document.getElementById("count-all").textContent = archive.length;
    document.getElementById("count-news").textContent = archive.filter(function(item) { return item.tipo === "noticia"; }).length;
    document.getElementById("count-video").textContent = archive.filter(function(item) { return item.tipo === "video"; }).length;

    document.querySelectorAll(".pitwall-filter").forEach(function(button) {
      button.setAttribute("aria-pressed", String(button.getAttribute("data-filter") === filter));
    });

    var empty = document.getElementById("feed-empty");
    empty.hidden = indices.length > 0;
    empty.textContent = archive.length
      ? "SEM REGISTOS DO TIPO " + filter.toUpperCase() + "."
      : "SEM REGISTOS DISPONÍVEIS. AGUARDANDO SINCRONIZAÇÃO.";
  }

  function renderMonitor() {
    var item = archive[selectedIndex];
    if (!item) return;

    document.getElementById("monitor-code").textContent = "REG. " + code(selectedIndex);
    document.getElementById("monitor-kind").textContent = item.tipo === "video" ? "VÍDEO / YOUTUBE F1" : "NOTÍCIA / TELEMETRIA";
    document.getElementById("monitor-title").textContent = item.title;
    document.getElementById("monitor-meta").textContent = metadata(item);
    document.getElementById("monitor-summary").textContent = item.summary || "O feed não disponibilizou um resumo para este registo.";
    document.getElementById("monitor-source").textContent = item.tipo === "video" ? "ABRIR NO YOUTUBE ↗" : "ABRIR FONTE EXTERNA ↗";
    document.getElementById("monitor-source").href = item.link;
    document.getElementById("monitor-position").textContent = "REG. " + code(selectedIndex) + " / " + String(archive.length).padStart(3, "0");

    var visible = filteredIndices();
    var position = visible.indexOf(selectedIndex);
    document.getElementById("monitor-previous").disabled = position < 0 || position >= visible.length - 1;
    document.getElementById("monitor-next").disabled = position <= 0;
    visual.textContent = "";

    if (item.tipo === "video" && item.videoId) {
      var frame = document.createElement("iframe");
      frame.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(item.videoId) + "?autoplay=1&mute=1&rel=0";
      frame.title = "Vídeo Formula 1: " + item.title;
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      visual.appendChild(frame);
    } else if (item.image) {
      addImage(visual, item, item.title);
    } else {
      visual.appendChild(fallbackGraphic(item));
    }
  }

  function openMonitor(index, trigger) {
    selectedIndex = index;
    focusReturn = trigger;
    renderMonitor();
    overlay.hidden = false;
    document.body.classList.add("monitor-open");
    document.getElementById("monitor-close").focus();
  }

  function closeMonitor() {
    overlay.hidden = true;
    document.body.classList.remove("monitor-open");
    visual.textContent = "";
    if (focusReturn && focusReturn.focus) focusReturn.focus();
  }

  function moveMonitor(direction) {
    var visible = filteredIndices();
    var position = visible.indexOf(selectedIndex);
    var next = position + direction;
    if (position < 0 || next < 0 || next >= visible.length) return;
    selectedIndex = visible[next];
    panel.classList.remove("is-updating");
    void panel.offsetWidth;
    panel.classList.add("is-updating");
    renderMonitor();
  }

  document.querySelectorAll(".pitwall-filter").forEach(function(button) {
    button.addEventListener("click", function() {
      filter = button.getAttribute("data-filter");
      renderFeed();
    });
  });
  document.getElementById("monitor-previous").addEventListener("click", function() { moveMonitor(1); });
  document.getElementById("monitor-next").addEventListener("click", function() { moveMonitor(-1); });
  document.getElementById("monitor-close").addEventListener("click", closeMonitor);
  overlay.addEventListener("click", function(event) {
    if (event.target === overlay) closeMonitor();
  });
  document.addEventListener("keydown", function(event) {
    if (overlay.hidden) return;
    if (event.key === "Escape") {
      closeMonitor();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveMonitor(1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      moveMonitor(-1);
    }
  });

  var saved = readArchive();
  archive = saved.slice();
  renderFeed();

  fetch("data/news.json", { cache: "no-store" })
    .then(function(response) {
      if (!response.ok) throw new Error("Não foi possível sincronizar o feed de notícias.");
      return response.json();
    })
    .then(function(feed) {
      if (!Array.isArray(feed)) throw new Error("Formato inválido no feed de notícias.");
      archive = mergeNews(feed, saved);
      renderFeed();
      syncStatus.textContent = "LIVE SYNC · " + new Intl.DateTimeFormat("pt-PT", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Lisbon"
      }).format(new Date());
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(archive));
        message.textContent = "ARQUIVO LOCAL SINCRONIZADO · " + archive.length + " / " + MAX_NEWS + " REGISTOS";
      } catch (error) {
        message.textContent = "SYNC ONLINE, MAS O ARQUIVO LOCAL NÃO PÔDE SER GRAVADO: " + error.message;
      }
    })
    .catch(function(error) {
      syncStatus.textContent = saved.length ? "LIVE SYNC · ARQUIVO OFFLINE" : "LIVE SYNC · FALHA";
      message.textContent = error.message;
      console.error(error);
    });
})();
