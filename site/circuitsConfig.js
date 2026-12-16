(function (global) {
  "use strict";

  // Dicionário completo com os 26 circuitos de F1 das temporadas de 2026 e 2027
  // Coordenadas centrais [lon, lat], zoom ideal, bearing inicial (-25° padrão 3D) e limites GPS reais
  const CIRCUITS_GEO_CONFIG = {
    bahrain: {
      id: "bahrain",
      name: "Bahrain International Circuit",
      circuitKeys: [63],
      shortNames: ["sakhir", "bahrain", "bahrain international circuit"],
      center: [50.5112, 26.0325],
      zoom: 14.5,
      bearing: -25,
      gpsBounds: [50.5030, 26.0258, 50.5194, 26.0392],
      bacingerId: "bh-2002",
      turns: 15
    },
    jeddah: {
      id: "jeddah",
      name: "Jeddah Corniche Circuit",
      circuitKeys: [149],
      shortNames: ["jeddah", "saudi arabia", "jeddah corniche circuit"],
      center: [39.1044, 21.6319],
      zoom: 14.0,
      bearing: -25,
      gpsBounds: [39.0972, 21.6212, 39.1116, 21.6458],
      bacingerId: "sa-2021",
      turns: 27
    },
    albert_park: {
      id: "albert_park",
      name: "Albert Park Circuit",
      circuitKeys: [10],
      shortNames: ["melbourne", "albert park", "australia"],
      center: [144.9685, -37.8497],
      zoom: 14.4,
      bearing: -25,
      gpsBounds: [144.9595, -37.8569, 144.9775, -37.8416],
      bacingerId: "au-1953",
      turns: 14
    },
    suzuka: {
      id: "suzuka",
      name: "Suzuka International Racing Course",
      circuitKeys: [46],
      shortNames: ["suzuka", "japan"],
      center: [136.5390, 34.8431],
      zoom: 14.3,
      bearing: -25,
      gpsBounds: [136.5280, 34.8365, 136.5498, 34.8497],
      bacingerId: "jp-1962",
      turns: 18
    },
    shanghai: {
      id: "shanghai",
      name: "Shanghai International Circuit",
      circuitKeys: [49],
      shortNames: ["shanghai", "china"],
      center: [121.2206, 31.3389],
      zoom: 14.4,
      bearing: -25,
      gpsBounds: [121.2116, 31.3324, 121.2298, 31.3455],
      bacingerId: "cn-2004",
      turns: 16
    },
    miami: {
      id: "miami",
      name: "Miami International Autodrome",
      circuitKeys: [151],
      shortNames: ["miami", "miami gardens"],
      center: [-80.2389, 25.9581],
      zoom: 14.6,
      bearing: -25,
      gpsBounds: [-80.2475, 25.9542, -80.2300, 25.9619],
      bacingerId: "us-2022",
      turns: 19
    },
    villeneuve: {
      id: "villeneuve",
      name: "Circuit Gilles-Villeneuve",
      circuitKeys: [23],
      shortNames: ["montreal", "villeneuve", "gilles villeneuve", "canada"],
      center: [-73.5228, 45.5005],
      zoom: 14.5,
      bearing: -25,
      gpsBounds: [-73.5305, 45.4938, -73.5150, 45.5082],
      bacingerId: "ca-1978",
      turns: 14
    },
    monaco: {
      id: "monaco",
      name: "Circuit de Monaco",
      circuitKeys: [22],
      shortNames: ["monte carlo", "monaco"],
      center: [7.4206, 43.7347],
      zoom: 15.2,
      bearing: -25,
      gpsBounds: [7.4150, 43.7302, 7.4295, 43.7400],
      bacingerId: "mc-1929",
      turns: 19
    },
    catalunya: {
      id: "catalunya",
      name: "Circuit de Barcelona-Catalunya",
      circuitKeys: [15],
      shortNames: ["catalunya", "barcelona", "montmelo", "barcelona-catalunya"],
      center: [2.2570, 41.5700],
      zoom: 14.6,
      bearing: -25,
      gpsBounds: [2.2498, 41.5642, 2.2644, 41.5762],
      bacingerId: "es-1991",
      turns: 14
    },
    madring: {
      id: "madring",
      name: "Madring (Circuito de Madrid)",
      circuitKeys: [153, 154, 155, 156],
      shortNames: ["madrid", "madring", "ifema", "valdebebas"],
      center: [-3.6200, 40.4710],
      zoom: 14.0,
      bearing: -25,
      gpsBounds: [-3.6320, 40.4600, -3.6060, 40.4835],
      bacingerId: "es-2026",
      turns: 22
    },
    red_bull_ring: {
      id: "red_bull_ring",
      name: "Red Bull Ring",
      circuitKeys: [19],
      shortNames: ["spielberg", "red bull ring", "austria"],
      center: [14.7647, 47.2197],
      zoom: 14.7,
      bearing: -25,
      gpsBounds: [14.7568, 47.2155, 14.7728, 47.2260],
      bacingerId: "at-1969",
      turns: 10
    },
    silverstone: {
      id: "silverstone",
      name: "Silverstone Circuit",
      circuitKeys: [2],
      shortNames: ["silverstone", "great britain"],
      center: [-1.0169, 52.0736],
      zoom: 14.3,
      bearing: -25,
      gpsBounds: [-1.0265, 52.0645, -1.0070, 52.0815],
      bacingerId: "gb-1948",
      turns: 18
    },
    spa: {
      id: "spa",
      name: "Circuit de Spa-Francorchamps",
      circuitKeys: [7],
      shortNames: ["spa", "spa-francorchamps", "francorchamps", "stavelot"],
      center: [5.9714, 50.4372],
      zoom: 13.7,
      bearing: -25,
      gpsBounds: [5.9595, 50.4278, 5.9830, 50.4465],
      bacingerId: "be-1925",
      turns: 19
    },
    hungaroring: {
      id: "hungaroring",
      name: "Hungaroring",
      circuitKeys: [4],
      shortNames: ["hungaroring", "budapest", "mogyorod", "hungary"],
      center: [19.2486, 47.5812],
      zoom: 14.7,
      bearing: -25,
      gpsBounds: [19.2412, 47.5758, 19.2562, 47.5872],
      bacingerId: "hu-1986",
      turns: 14
    },
    zandvoort: {
      id: "zandvoort",
      name: "Circuit Zandvoort",
      circuitKeys: [55],
      shortNames: ["zandvoort", "netherlands"],
      center: [4.5409, 52.3888],
      zoom: 14.8,
      bearing: -25,
      gpsBounds: [4.5345, 52.3832, 4.5505, 52.3935],
      bacingerId: "nl-1948",
      turns: 14
    },
    monza: {
      id: "monza",
      name: "Autodromo Nazionale Monza",
      circuitKeys: [39],
      shortNames: ["monza", "italy"],
      center: [9.2811, 45.6206],
      zoom: 14.2,
      bearing: -25,
      gpsBounds: [9.2742, 45.6115, 9.2912, 45.6302],
      bacingerId: "it-1922",
      turns: 11
    },
    baku: {
      id: "baku",
      name: "Baku City Circuit",
      circuitKeys: [144],
      shortNames: ["baku", "azerbaijan"],
      center: [49.8475, 40.3712],
      zoom: 14.3,
      bearing: -25,
      gpsBounds: [49.8325, 40.3625, 49.8605, 40.3775],
      bacingerId: "az-2016",
      turns: 20
    },
    marina_bay: {
      id: "marina_bay",
      name: "Marina Bay Street Circuit",
      circuitKeys: [61],
      shortNames: ["marina bay", "singapore"],
      center: [103.8605, 1.2914],
      zoom: 14.5,
      bearing: -25,
      gpsBounds: [103.8510, 1.2858, 103.8685, 1.2965],
      bacingerId: "sg-2008",
      turns: 19
    },
    americas: {
      id: "americas",
      name: "Circuit of the Americas",
      circuitKeys: [9],
      shortNames: ["austin", "americas", "cota", "circuit of the americas"],
      center: [-97.6380, 30.1345],
      zoom: 14.4,
      bearing: -25,
      gpsBounds: [-97.6485, 30.1282, -97.6285, 30.1412],
      bacingerId: "us-2012",
      turns: 20
    },
    rodriguez: {
      id: "rodriguez",
      name: "Autódromo Hermanos Rodríguez",
      circuitKeys: [65],
      shortNames: ["mexico city", "rodriguez", "hermanos rodriguez", "mexico"],
      center: [-99.0907, 19.4042],
      zoom: 14.6,
      bearing: -25,
      gpsBounds: [-99.1012, 19.3990, -99.0805, 19.4095],
      bacingerId: "mx-1962",
      turns: 17
    },
    interlagos: {
      id: "interlagos",
      name: "Autódromo José Carlos Pace (Interlagos)",
      circuitKeys: [14],
      shortNames: ["interlagos", "sao paulo", "brazil"],
      center: [-46.6977, -23.7016],
      zoom: 14.7,
      bearing: -25,
      gpsBounds: [-46.7042, -23.7072, -46.6915, -23.6960],
      bacingerId: "br-1940",
      turns: 15
    },
    vegas: {
      id: "vegas",
      name: "Las Vegas Strip Circuit",
      circuitKeys: [152],
      shortNames: ["las vegas", "vegas"],
      center: [-115.1665, 36.1147],
      zoom: 14.1,
      bearing: -25,
      gpsBounds: [-115.1745, 36.1055, -115.1585, 36.1245],
      bacingerId: "us-2023",
      turns: 17
    },
    losail: {
      id: "losail",
      name: "Lusail International Circuit",
      circuitKeys: [150],
      shortNames: ["lusail", "losail", "qatar"],
      center: [51.4542, 25.4900],
      zoom: 14.5,
      bearing: -25,
      gpsBounds: [51.4455, 25.4820, 51.4630, 25.4980],
      bacingerId: "qa-2004",
      turns: 16
    },
    yas_marina: {
      id: "yas_marina",
      name: "Yas Marina Circuit",
      circuitKeys: [70],
      shortNames: ["yas marina", "yas island", "abu dhabi"],
      center: [54.6031, 24.4695],
      zoom: 14.5,
      bearing: -25,
      gpsBounds: [54.5945, 24.4622, 54.6115, 24.4775],
      bacingerId: "ae-2009",
      turns: 16
    },
    portimao: {
      id: "portimao",
      name: "Autódromo Internacional do Algarve (Portimão)",
      circuitKeys: [146],
      shortNames: ["portimao", "algarve", "portugal"],
      center: [-8.6283, 37.2294],
      zoom: 14.6,
      bearing: -25,
      gpsBounds: [-8.6365, 37.2235, -8.6200, 37.2355],
      bacingerId: "pt-2008",
      turns: 15
    },
    istanbul: {
      id: "istanbul",
      name: "Intercity Istanbul Park",
      circuitKeys: [147],
      shortNames: ["istanbul", "istanbul park", "tuzla", "turkey", "turkiye"],
      center: [29.4058, 40.9532],
      zoom: 14.4,
      bearing: -25,
      gpsBounds: [29.3970, 40.9465, 29.4150, 40.9600],
      bacingerId: "tr-2005",
      turns: 14
    },
    imola: {
      id: "imola",
      name: "Autodromo Enzo e Dino Ferrari (Imola)",
      circuitKeys: [21],
      shortNames: ["imola", "emilia romagna"],
      center: [11.7133, 44.3439],
      zoom: 14.5,
      bearing: -25,
      gpsBounds: [11.7010, 44.3378, 11.7255, 44.3488],
      bacingerId: "it-1953",
      turns: 19
    }
  };

  function normalizeText(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function resolveCircuitConfig(sessionInfo) {
    if (!sessionInfo) return null;
    const circuitKey = Number(sessionInfo.circuit_key ?? sessionInfo.circuitKey);
    const entries = Object.values(CIRCUITS_GEO_CONFIG);

    if (Number.isFinite(circuitKey)) {
      const byKey = entries.find(cfg => Array.isArray(cfg.circuitKeys) && cfg.circuitKeys.includes(circuitKey));
      if (byKey) return byKey;
    }

    const haystack = normalizeText([
      sessionInfo.circuit_short_name,
      sessionInfo.circuitShortName,
      sessionInfo.location,
      sessionInfo.country_name,
      sessionInfo.countryName,
      sessionInfo.meeting_name,
      sessionInfo.name
    ].join(" "));

    if (!haystack) return null;

    return entries.find(cfg =>
      cfg.shortNames.some(alias => haystack.includes(normalizeText(alias)))
    ) || null;
  }

  global.CIRCUITS_GEO_CONFIG = CIRCUITS_GEO_CONFIG;
  global.resolveCircuitConfig = resolveCircuitConfig;
})(window);
