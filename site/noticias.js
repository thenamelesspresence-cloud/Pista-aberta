(function() {
  var STORAGE_KEY = "pista-aberta-news-v1";
  var MAX_NEWS = 200;
  var PAGE_SIZE = 9;
  var archive = [];
  var drivers = [];
  var selectedDriver = null;
  var currentPage = 1;
  var readerItems = [];
  var readerIndex = -1;
  var focusReturn = null;
  var heroSlot = document.getElementById("hero-news");
  var latestLead = document.getElementById("latest-lead");
  var latestSecondary = document.getElementById("latest-secondary");
  var importantList = document.getElementById("important-list");
  var driverCarousel = document.getElementById("driver-carousel");
  var videoFeature = document.getElementById("video-feature");
  var videoList = document.getElementById("video-list");
  var videoThumbnails = document.getElementById("video-thumbnails");
  var archiveGrid = document.getElementById("archive-grid");
  var modal = document.getElementById("reader-modal");
  var modalMedia = document.getElementById("reader-media");
  var modalDialog = document.querySelector(".reader-dialog");
  var feedMessage = document.getElementById("feed-message");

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
    var fromLink = String(link || "").match(/(?:[?&]v=|youtu\.be\/|\/(?:embed|shorts)\/)([A-Za-z0-9_-]{11})/i);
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
    if (!value) return "Data indisponível";
    var partial = String(value).match(/^(\d{1,2})\/(\d{1,2})$/);
    if (partial) return partial[1].padStart(2, "0") + "/" + partial[2].padStart(2, "0");
    var date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("pt-PT", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Europe/Lisbon"
    }).format(date);
  }

  function normalize(raw) {
    if (!raw || typeof raw !== "object") return null;
    var link = textValue(raw.link, raw.u, raw.url);
    var title = textValue(raw.title, raw.titulo, raw.t);
    if (!/^https?:\/\//i.test(link) || !title) return null;

    var source = textValue(raw.source, raw.nome, raw.s) || "Fonte RSS";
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
      feedMessage.textContent = "Não foi possível ler o arquivo local: " + error.message;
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

  function articles() {
    return archive.filter(function(item) { return item.tipo !== "video"; });
  }

  function videos() {
    return archive.filter(function(item) { return item.tipo === "video"; });
  }

  function articleLabel(item) {
    return item.tipo === "video" ? "VÍDEO F1" : "F1";
  }

  function imagePlaceholder(label) {
    var placeholder = el("div", "media-placeholder");
    placeholder.setAttribute("role", "img");
    placeholder.setAttribute("aria-label", label || "Capa editorial F1");
    placeholder.appendChild(el("span", "placeholder-mark", "F1"));
    placeholder.appendChild(el("span", "placeholder-copy", "PISTA ABERTA"));
    return placeholder;
  }

  function media(item, className, imageUrl) {
    var frame = el("div", className);
    var url = imageUrl || item.image;
    if (!url && item.tipo === "video" && item.videoId) {
      url = "https://i.ytimg.com/vi/" + encodeURIComponent(item.videoId) + "/hqdefault.jpg";
    }
    if (!url) {
      frame.appendChild(imagePlaceholder(item.title));
      return frame;
    }
    var image = document.createElement("img");
    image.src = url;
    image.alt = item.title;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", function() {
      if (image.parentNode) image.parentNode.replaceChild(imagePlaceholder(item.title), image);
    }, { once: true });
    frame.appendChild(image);
    return frame;
  }

  function openReader(item, items, trigger) {
    readerItems = items;
    readerIndex = items.findIndex(function(candidate) { return candidate.link === item.link; });
    if (readerIndex < 0) {
      readerItems = [item];
      readerIndex = 0;
    }
    focusReturn = trigger || document.activeElement;
    renderReader();
    modal.hidden = false;
    document.body.classList.add("reader-open");
    document.getElementById("reader-close").focus();
  }

  function renderReader() {
    var item = readerItems[readerIndex];
    if (!item) return;
    var isVideo = item.tipo === "video" && item.videoId;
    document.getElementById("reader-label").textContent = isVideo ? "F1 / VÍDEO" : "F1 / NOTÍCIA";
    document.getElementById("reader-title").textContent = item.title;
    document.getElementById("reader-meta").textContent = item.source + " · " + formatDate(item.date);
    document.getElementById("reader-summary").textContent = item.summary || "Consulte a fonte para mais detalhes.";
    var source = document.getElementById("reader-source");
    source.href = item.link;
    source.textContent = isVideo ? "Ver no YouTube ↗" : "Ler a notícia na fonte ↗";
    document.getElementById("reader-position").textContent = (readerIndex + 1) + " / " + readerItems.length;
    document.getElementById("reader-previous").disabled = readerIndex <= 0;
    document.getElementById("reader-next").disabled = readerIndex >= readerItems.length - 1;
    modalMedia.textContent = "";

    if (isVideo) {
      var frame = document.createElement("iframe");
      frame.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(item.videoId) + "?autoplay=1&rel=0";
      frame.title = "Vídeo Formula 1: " + item.title;
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      modalMedia.appendChild(frame);
    } else {
      modalMedia.appendChild(media(item, "reader-image"));
    }
  }

  function closeReader() {
    modal.hidden = true;
    document.body.classList.remove("reader-open");
    modalMedia.textContent = "";
    if (focusReturn && focusReturn.focus) focusReturn.focus();
  }

  function moveReader(direction) {
    var next = readerIndex + direction;
    if (next < 0 || next >= readerItems.length) return;
    readerIndex = next;
    renderReader();
  }

  function createArticleButton(item, className, items) {
    var button = el("button", className);
    button.type = "button";
    button.setAttribute("aria-label", "Ler: " + item.title);
    button.appendChild(media(item, "article-image"));
    var body = el("span", "article-button-copy");
    var meta = el("span", "article-meta-line");
    meta.appendChild(el("span", "category-tag", articleLabel(item)));
    meta.appendChild(el("time", "article-date", formatDate(item.date)));
    body.appendChild(meta);
    body.appendChild(el("span", "article-button-title", item.title));
    button.appendChild(body);
    button.addEventListener("click", function() { openReader(item, items, button); });
    return button;
  }

  function renderHero(news) {
    heroSlot.textContent = "";
    if (!news.length) {
      heroSlot.appendChild(el("p", "editorial-empty", "A notícia principal aparecerá quando o feed sincronizar."));
      return;
    }
    var item = news[0];
    var hero = el("article", "hero-split-card");
    hero.appendChild(media(item, "hero-image"));
    var copy = el("div", "hero-copy");
    var eyebrow = el("p", "hero-kicker");
    eyebrow.appendChild(el("span", "category-tag", "F1"));
    eyebrow.appendChild(el("time", "article-date", formatDate(item.date)));
    copy.appendChild(eyebrow);
    copy.appendChild(el("h2", "hero-title", item.title));
    copy.appendChild(el("p", "hero-source", item.source));
    var action = el("button", "pill-button", "Ler a notícia →");
    action.type = "button";
    action.addEventListener("click", function() { openReader(item, news, action); });
    copy.appendChild(action);
    hero.appendChild(copy);
    heroSlot.appendChild(hero);
  }

  function renderLatest(news) {
    latestLead.textContent = "";
    latestSecondary.textContent = "";
    importantList.textContent = "";

    var lead = news[1] || news[0];
    if (lead) {
      var leadButton = el("button", "latest-lead-card");
      leadButton.type = "button";
      leadButton.setAttribute("aria-label", "Ler: " + lead.title);
      leadButton.appendChild(media(lead, "latest-lead-image"));
      var overlay = el("span", "latest-lead-overlay");
      overlay.appendChild(el("span", "category-tag", "F1"));
      overlay.appendChild(el("span", "latest-lead-title", lead.title));
      overlay.appendChild(el("span", "latest-lead-date", formatDate(lead.date)));
      leadButton.appendChild(overlay);
      leadButton.addEventListener("click", function() { openReader(lead, news, leadButton); });
      latestLead.appendChild(leadButton);
    }

    news.slice(2, 4).forEach(function(item) {
      latestSecondary.appendChild(createArticleButton(item, "latest-secondary-card", news));
    });

    news.slice(0, 5).forEach(function(item, index) {
      var row = el("li", "important-item");
      var button = el("button", "important-button");
      button.type = "button";
      button.setAttribute("aria-label", "Ler notícia número " + (index + 1) + ": " + item.title);
      button.appendChild(el("span", "important-number", String(index + 1)));
      var text = el("span", "important-copy");
      text.appendChild(el("span", "important-title", item.title));
      text.appendChild(el("time", "article-date", formatDate(item.date)));
      button.appendChild(text);
      button.appendChild(media(item, "important-image"));
      button.addEventListener("click", function() { openReader(item, news, button); });
      row.appendChild(button);
      importantList.appendChild(row);
    });
  }

  function normalizedText(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  function driverMatches(item, driver) {
    var text = normalizedText(item.title + " " + item.summary);
    var keys = [driver.firstName + " " + driver.lastName, driver.name, driver.lastName];
    return keys.some(function(key) {
      var normalized = normalizedText(key).trim();
      return normalized.length > 2 && text.indexOf(normalized) !== -1;
    });
  }

  function driverNewsCount(driver, news) {
    return news.filter(function(item) { return driverMatches(item, driver); }).length;
  }

  function driverName(driver) {
    return [driver.firstName, driver.lastName].filter(Boolean).join(" ") || driver.name || "Piloto";
  }

  function renderDrivers(news) {
    driverCarousel.textContent = "";
    var mentioned = drivers.filter(function(driver) { return driverNewsCount(driver, news) > 0; });
    document.getElementById("drivers-empty").hidden = mentioned.length > 0;
    mentioned.forEach(function(driver) {
      var button = el("button", "driver-card" + (selectedDriver && selectedDriver.number === driver.number ? " is-selected" : ""));
      button.type = "button";
      button.setAttribute("aria-pressed", String(Boolean(selectedDriver && selectedDriver.number === driver.number)));
      button.style.setProperty("--team-colour", /^#[0-9a-f]{6}$/i.test(driver.teamColour || "") ? driver.teamColour : "#E10600");
      var avatar = el("span", "driver-avatar");
      var initials = el("span", "driver-initials", driver.acronym || "F1");
      avatar.appendChild(initials);
      var imageUrl = /^https:\/\//i.test(driver.headshot || "") ? driver.headshot : "";
      if (imageUrl) {
        var image = document.createElement("img");
        image.src = imageUrl;
        image.alt = driverName(driver);
        image.loading = "lazy";
        image.addEventListener("error", function() {
          image.style.display = "none";
          avatar.classList.remove("has-photo");
        }, { once: true });
        avatar.classList.add("has-photo");
        avatar.appendChild(image);
      }
      button.appendChild(avatar);
      button.appendChild(el("span", "driver-name", driverName(driver)));
      button.appendChild(el("span", "driver-team", driver.team));
      var count = driverNewsCount(driver, news);
      button.appendChild(el("span", "driver-count", count + (count === 1 ? " notícia" : " notícias")));
      button.addEventListener("click", function() {
        selectedDriver = selectedDriver && selectedDriver.number === driver.number ? null : driver;
        currentPage = 1;
        renderDrivers(news);
        renderArchive(news);
        var archiveSection = document.getElementById("archive-section");
        if (archiveSection) {
          archiveSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      driverCarousel.appendChild(button);
    });
    document.getElementById("clear-driver-filter").hidden = !selectedDriver;
  }

  function renderVideos(videoItems) {
    videoFeature.textContent = "";
    videoList.textContent = "";
    videoThumbnails.textContent = "";
    var empty = document.getElementById("videos-empty");
    empty.hidden = videoItems.length > 0;
    if (!videoItems.length) empty.textContent = "Os próximos vídeos oficiais aparecerão aqui após a sincronização.";
    if (!videoItems.length) return;

    var main = videoItems[0];
    var feature = el("button", "video-feature-card");
    feature.type = "button";
    feature.setAttribute("aria-label", "Reproduzir vídeo: " + main.title);
    feature.appendChild(media(main, "video-feature-image"));
    feature.appendChild(el("span", "video-play", "▶"));
    var mainCopy = el("span", "video-feature-copy");
    mainCopy.appendChild(el("span", "category-tag", "FORMULA 1"));
    mainCopy.appendChild(el("span", "video-feature-title", main.title));
    mainCopy.appendChild(el("time", "article-date", formatDate(main.date)));
    feature.appendChild(mainCopy);
    feature.addEventListener("click", function() { openReader(main, videoItems, feature); });
    videoFeature.appendChild(feature);

    videoItems.slice(1, 5).forEach(function(item) {
      var button = el("button", "video-list-item");
      button.type = "button";
      button.setAttribute("aria-label", "Reproduzir vídeo: " + item.title);
      button.appendChild(media(item, "video-list-image"));
      var text = el("span", "video-list-copy");
      text.appendChild(el("span", "video-list-title", item.title));
      text.appendChild(el("time", "article-date", formatDate(item.date)));
      button.appendChild(text);
      button.appendChild(el("span", "video-list-play", "▶"));
      button.addEventListener("click", function() { openReader(item, videoItems, button); });
      videoList.appendChild(button);
    });

    videoItems.slice(0, 8).forEach(function(item) {
      var button = el("button", "video-thumb-button");
      button.type = "button";
      button.setAttribute("aria-label", "Reproduzir vídeo: " + item.title);
      button.appendChild(media(item, "video-thumb-image"));
      button.appendChild(el("span", "video-thumb-title", item.title));
      button.addEventListener("click", function() { openReader(item, videoItems, button); });
      videoThumbnails.appendChild(button);
    });
  }

  function archiveItems(news) {
    var featuredLinks = Object.create(null);
    if (!selectedDriver) news.slice(0, 5).forEach(function(item) { featuredLinks[item.link] = true; });
    return news.filter(function(item) {
      if (featuredLinks[item.link]) return false;
      return !selectedDriver || driverMatches(item, selectedDriver);
    });
  }

  function renderArchive(news) {
    var items = archiveItems(news);
    var totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    currentPage = Math.min(currentPage, totalPages);
    var start = (currentPage - 1) * PAGE_SIZE;
    var pageItems = items.slice(start, start + PAGE_SIZE);
    archiveGrid.textContent = "";
    pageItems.forEach(function(item) {
      archiveGrid.appendChild(createArticleButton(item, "archive-card", news));
    });

    var empty = document.getElementById("archive-empty");
    empty.hidden = items.length > 0;
    document.getElementById("archive-filter-label").textContent = selectedDriver
      ? "Notícias sobre " + driverName(selectedDriver)
      : "As últimas histórias do paddock";
    document.getElementById("clear-driver-filter").hidden = !selectedDriver;
    document.getElementById("page-indicator").textContent = currentPage + " / " + totalPages;
    document.getElementById("page-previous").disabled = currentPage <= 1;
    document.getElementById("page-next").disabled = currentPage >= totalPages;
    document.getElementById("archive-pagination").hidden = items.length <= PAGE_SIZE;
  }

  function renderAll() {
    var news = articles();
    renderHero(news);
    renderLatest(news);
    renderDrivers(news);
    renderVideos(videos());
    renderArchive(news);
    document.getElementById("archive-count").textContent = archive.length + " / " + MAX_NEWS + " histórias";
  }

  function loadNews(saved) {
    fetch("data/news.json", { cache: "no-store" })
      .then(function(response) {
        if (!response.ok) throw new Error("Não foi possível sincronizar o feed de notícias.");
        return response.json();
      })
      .then(function(feed) {
        if (!Array.isArray(feed)) throw new Error("Formato inválido no feed de notícias.");
        archive = mergeNews(feed, saved);
        renderAll();
        document.getElementById("sync-status").textContent = "Atualizado às " + new Intl.DateTimeFormat("pt-PT", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/Lisbon"
        }).format(new Date());
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(archive));
          feedMessage.textContent = ""; // a etiqueta junto ao carro já mostra a hora e o total
        } catch (error) {
          feedMessage.textContent = "Feed atualizado, mas o arquivo local não pôde ser gravado: " + error.message;
        }
      })
      .catch(function(error) {
        document.getElementById("sync-status").textContent = saved.length ? "A mostrar arquivo offline" : "Falha na sincronização";
        feedMessage.textContent = error.message;
        console.error(error);
      });
  }

  function loadDrivers() {
    fetch("data/drivers.json", { cache: "no-store" })
      .then(function(response) {
        if (!response.ok) throw new Error("Não foi possível carregar os dados OpenF1.");
        return response.json();
      })
      .then(function(data) {
        if (!Array.isArray(data)) throw new Error("Formato inválido nos dados OpenF1.");
        drivers = data;
        renderDrivers(articles());
      })
      .catch(function(error) {
        drivers = [];
        document.getElementById("drivers-empty").hidden = false;
        document.getElementById("drivers-empty").textContent = "Dados OpenF1 indisponíveis: " + error.message;
        console.warn(error);
      });
  }

  document.getElementById("clear-driver-filter").addEventListener("click", function() {
    selectedDriver = null;
    currentPage = 1;
    renderAll();
  });
  document.getElementById("page-previous").addEventListener("click", function() {
    if (currentPage > 1) {
      currentPage--;
      renderArchive(articles());
    }
  });
  document.getElementById("page-next").addEventListener("click", function() {
    currentPage++;
    renderArchive(articles());
  });
  document.getElementById("reader-close").addEventListener("click", closeReader);
  document.getElementById("reader-previous").addEventListener("click", function() { moveReader(-1); });
  document.getElementById("reader-next").addEventListener("click", function() { moveReader(1); });
  modal.addEventListener("click", function(event) {
    if (event.target === modal || event.target.classList.contains("reader-backdrop")) closeReader();
  });
  document.addEventListener("keydown", function(event) {
    if (modal.hidden) return;
    if (event.key === "Escape") {
      closeReader();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveReader(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      moveReader(1);
    } else if (event.key === "Tab") {
      var focusable = modalDialog.querySelectorAll("button:not(:disabled), a[href]");
      if (!focusable.length) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  var saved = readArchive();
  archive = saved.slice();
  renderAll();
  loadNews(saved);
  loadDrivers();
})();
