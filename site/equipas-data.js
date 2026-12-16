// Dados das equipas de F1 (grelha de 2026).
// cor = cor da equipa | apiId = id da equipa na API Jolpica/Ergast
window.EQUIPAS = [
  {
    nome: "Alpine", slug: "alpine", cor: "#2293D1", corSecundaria: "#101827", apiId: "alpine", logoScale: 1.65, carro: "img/logos/carros/f1-alpine.png", carFlip: true,
    motor: "Mercedes", sede: "Enstone, Reino Unido", chefe: "Steve Nielsen (diretor-geral)",
    titulos: 2, vitorias: 21, poles: 20,
    historia: "A base de Enstone tem uma longa tradição na F1, passando por Benetton, Renault e Lotus. Os dois títulos de construtores (2005 e 2006) foram conquistados como Renault, com Fernando Alonso. Desde 2021 corre com o nome Alpine.",
    pilotos: ["Pierre Gasly", "Franco Colapinto"]
  },
  {
    nome: "Aston Martin", slug: "aston-martin", cor: "#229971", corSecundaria: "#C5FF00", apiId: "aston_martin", logoScale: 1.15, carro: "img/logos/carros/f1-astonmartin.png", carFlip: true,
    motor: "Honda", sede: "Silverstone, Reino Unido", chefe: "Adrian Newey",
    titulos: 0, vitorias: 1, poles: 1,
    historia: "A estrutura nasceu como Jordan em 1991 e passou por Midland, Spyker, Force India e Racing Point, até se tornar Aston Martin em 2021. Em 2026 inicia uma nova era com motores Honda.",
    pilotos: ["Fernando Alonso", "Lance Stroll"]
  },
  {
    nome: "Audi", slug: "audi", cor: "#F50537", corSecundaria: "#111111", apiId: "audi", logoScale: 1.65, carro: "img/logos/carros/f1-audi.png", carFlip: true,
    motor: "Audi", sede: "Hinwil, Suíça (chassis) · Neuburg, Alemanha (motor)", chefe: "Jonathan Wheatley",
    titulos: 0, vitorias: 1, poles: 1,
    historia: "A Audi assumiu a estrutura da Sauber e estreia-se como construtor oficial em 2026, com motor próprio.",
    pilotos: ["Nico Hülkenberg", "Gabriel Bortoleto"]
  },
  {
    nome: "Cadillac", slug: "cadillac", cor: "#9CA3AF", corSecundaria: "#111827", apiId: "cadillac", logoScale: 1.45, carro: "img/logos/carros/f1-cadillac.png", carFlip: true,
    motor: "Ferrari", sede: "Fishers, Indiana, EUA", chefe: "Graeme Lowdon",
    titulos: 0, vitorias: 0, poles: 0,
    historia: "A Cadillac, ligada à General Motors, é a equipa mais recente da grelha e estreia-se na F1 em 2026.",
    pilotos: ["Sergio Pérez", "Valtteri Bottas"]
  },
  {
    nome: "Ferrari", slug: "ferrari", cor: "#E8002D", corSecundaria: "#FFF4E8", apiId: "ferrari", logoScale: 1.10, carro: "img/logos/carros/f1-ferrari.png", carFlip: true,
    motor: "Ferrari", sede: "Maranello, Itália", chefe: "Frédéric Vasseur",
    titulos: 16, vitorias: 248, poles: 253,
    historia: "A Scuderia Ferrari é a única equipa presente em todas as épocas do Mundial desde 1950 e a mais titulada de sempre entre os construtores.",
    pilotos: ["Charles Leclerc", "Lewis Hamilton"]
  },
  {
    nome: "Haas", slug: "haas", cor: "#D6D8DA", corSecundaria: "#D71920", apiId: "haas", logoScale: 1.20, carro: "img/logos/carros/f1-haas.png", carFlip: true,
    motor: "Ferrari", sede: "Kannapolis, Carolina do Norte, EUA", chefe: "Ayao Komatsu",
    titulos: 0, vitorias: 0, poles: 1,
    historia: "Fundada por Gene Haas, estreou-se na F1 em 2016 e foi a primeira equipa americana na categoria em décadas.",
    pilotos: ["Rafael Câmara", "Oliver Bearman"]
  },
  {
    nome: "McLaren", slug: "mclaren", cor: "#FF8000", corSecundaria: "#111111", apiId: "mclaren", logoScale: 1.25, carro: "img/logos/carros/f1-mclaren.png", carFlip: true,
    motor: "Mercedes", sede: "Woking, Reino Unido", chefe: "Andrea Stella",
    titulos: 10, vitorias: 189, poles: 164,
    historia: "Fundada por Bruce McLaren em 1963, é uma das equipas mais históricas da F1, com eras marcantes de Senna, Prost, Hakkinen e Hamilton.",
    pilotos: ["Lando Norris", "Oscar Piastri"]
  },
  {
    nome: "Mercedes", slug: "mercedes", cor: "#27F4D2", corSecundaria: "#0B1718", apiId: "mercedes", logoScale: 1.55, carro: "img/logos/carros/f1-mercedes.png", carFlip: true,
    motor: "Mercedes", sede: "Brackley (chassis) · Brixworth (motor), Reino Unido", chefe: "Toto Wolff",
    titulos: 8, vitorias: 129, poles: 141,
    historia: "Entre 2014 e 2021 conquistou oito títulos de construtores consecutivos, o maior domínio da história da categoria.",
    pilotos: ["George Russell", "Kimi Antonelli"]
  },
  {
    nome: "Racing Bulls", slug: "racing-bulls", cor: "#6692FF", corSecundaria: "#F2F4F7", apiId: "rb", logoScale: 1.45, carro: "img/logos/carros/f1-racingbulls.png", carFlip: true,
    motor: "Red Bull Ford", sede: "Faenza, Itália", chefe: "Alan Permane",
    titulos: 0, vitorias: 2, poles: 1,
    historia: "Herdeira da Minardi, correu como Toro Rosso e AlphaTauri antes de adotar o nome Racing Bulls. É a equipa júnior da Red Bull.",
    pilotos: ["Liam Lawson", "Arvid Lindblad"]
  },
  {
    nome: "Red Bull Racing", slug: "red-bull", cor: "#3671C6", corSecundaria: "#F5C518", apiId: "red_bull", logoScale: 1.55, carro: "img/logos/carros/f1-redbull.png", carFlip: true,
    motor: "Red Bull Ford", sede: "Milton Keynes, Reino Unido", chefe: "Laurent Mekies",
    titulos: 6, vitorias: 122, poles: 103,
    historia: "Comprou a estrutura da Jaguar em 2005 e tornou-se uma potência com Sebastian Vettel e Max Verstappen. Em 2026 estreia o seu motor próprio, com a Ford.",
    pilotos: ["Max Verstappen", "Isack Hadjar"]
  },
  {
    nome: "Williams", slug: "williams", cor: "#64C4FF", corSecundaria: "#0B1E4B", apiId: "williams", logoScale: 1.10, carro: "img/logos/carros/f1-williams.png", carFlip: true,
    motor: "Mercedes", sede: "Grove, Reino Unido", chefe: "James Vowles",
    titulos: 9, vitorias: 114, poles: 128,
    historia: "Fundada em 1977 por Frank Williams e Patrick Head, dominou os anos 80 e 90 e está em fase de reconstrução.",
    pilotos: ["Alexander Albon", "Carlos Sainz"]
  }
];

// Mostra o logótipo da equipa dentro de "box".
// Procura img/logos/<slug>.svg, depois .png, .webp e .jpg. Se não houver nenhum, mostra as iniciais.
// Corta automaticamente o espaço vazio (transparente ou branco) à volta do desenho,
// para o logótipo ocupar o quadrado todo.
window.aparaLogo = function (img) {
  try {
    var w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return null;
    var k = 400 / Math.max(w, h);
    var cw = Math.round(w * k), ch = Math.round(h * k);
    var c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    var ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, cw, ch);
    var d = ctx.getImageData(0, 0, cw, ch).data;
    var minX = cw, minY = ch, maxX = -1, maxY = -1;
    for (var y = 0; y < ch; y++) {
      for (var x = 0; x < cw; x++) {
        var p = (y * cw + x) * 4;
        var vazio = d[p + 3] < 20 || (d[p] > 245 && d[p + 1] > 245 && d[p + 2] > 245);
        if (!vazio) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    var tw = maxX - minX + 1, th = maxY - minY + 1;
    var o = document.createElement("canvas");
    o.width = tw; o.height = th;
    o.getContext("2d").drawImage(c, minX, minY, tw, th, 0, 0, tw, th);
    return o.toDataURL("image/png");
  } catch (e) {
    return null; // se algo falhar, usa a imagem original
  }
};

window.montarLogo = function (box, slug, nome, opts) {
  opts = opts || {};
  var pad = opts.pad == null ? 6 : opts.pad;
  var exts = ["svg", "png", "webp", "jpg"], i = 0, V = "?v=3";
  var ini = nome.split(" ").map(function (p) { return p[0]; }).join("").slice(0, 2).toUpperCase();
  var img = new Image();
  img.alt = "Logótipo " + nome;
  img.onload = function () {
    var url = window.aparaLogo(img);
    var out = img;
    if (url) { out = new Image(); out.alt = img.alt; out.src = url; }
    out.style.cssText = "position:absolute;top:" + pad + "px;left:" + pad + "px;width:calc(100% - " + (2 * pad) + "px);height:calc(100% - " + (2 * pad) + "px);object-fit:contain;display:block";
    box.textContent = "";
    if (getComputedStyle(box).position === "static") box.style.position = "relative";
    box.style.border = "0";
    box.style.background = opts.bg || "#fff";
    box.style.padding = "0";
    box.appendChild(out);
  };
  img.onerror = function () {
    console.warn("Logótipo não encontrado: " + img.src);
    i++;
    if (i < exts.length) img.src = "img/logos/" + slug + "." + exts[i] + V;
  };
  box.textContent = ini;
  img.src = "img/logos/" + slug + "." + exts[0] + V;
};
