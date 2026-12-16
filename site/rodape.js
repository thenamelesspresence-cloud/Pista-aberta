/* Rodapé único da Pista Aberta: basta carregar este ficheiro em todas as páginas. */
(function () {
  var base = document.currentScript.src;
  var logo = new URL('img/logos/logo.png', base).href;
  var fundo = new URL('img/logos/calendario/rodape-fundo.webp', base).href;

  function montar() {
    // retira os rodapés antigos
    document.querySelectorAll('body > footer, .eq-footer, .home-footer, .editorial-footer')
      .forEach(function (el) { el.remove(); });

    var estilo = document.createElement('style');
    estilo.textContent = [
      'html body{position:relative!important;min-height:100vh;box-sizing:border-box;padding-bottom:var(--pa-altura,120px)!important}',
      '.pa-rodape{position:absolute;left:0;right:0;bottom:0;z-index:1;background:url("' + fundo + '") center/cover no-repeat,#050507;font-family:Archivo,system-ui,sans-serif;line-height:1.5;text-align:left}',
      '.pa-rodape *{box-sizing:border-box;margin:0;padding:0}',
      '.pa-rodape .pa-dentro{width:min(1480px,calc(100% - 120px));margin:0 auto;padding:18px 0 22px}',
      '.pa-rodape .pa-nota{font-size:12px;color:#6f7882;margin-bottom:18px}',
      '.pa-rodape .pa-linha{display:flex;align-items:center;justify-content:space-between;gap:16px}',
      '.pa-rodape .pa-marca{display:flex;align-items:center;gap:16px}',
      '.pa-rodape img{display:block;height:44px;width:auto}',
      '.pa-rodape .pa-texto{font-size:11px;letter-spacing:.17em;text-transform:uppercase;color:#9ca3af}',
      '@media (max-width:767px){.pa-rodape .pa-dentro{width:calc(100% - 32px)}.pa-rodape .pa-linha,.pa-rodape .pa-marca{flex-direction:column;text-align:center;gap:8px}}'
    ].join('\n');
    document.head.appendChild(estilo);

    var rodape = document.createElement('footer');
    rodape.className = 'pa-rodape';
    rodape.innerHTML =
      '<div class="pa-dentro">' +
        '<p class="pa-nota">Site não oficial, sem ligação à Fórmula 1 nem às equipas. Dados do calendário e resultados: API Jolpica-F1. Previsão meteorológica: Open-Meteo. Horários na tua hora local.</p>' +
        '<div class="pa-linha">' +
          '<div class="pa-marca"><img src="' + logo + '" alt="Pista Aberta"><span class="pa-texto">Tudo sobre a Fórmula 1</span></div>' +
          '<p class="pa-texto">Velocidade · Estratégia · Emoção</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(rodape);

    new ResizeObserver(function () {
      document.body.style.setProperty('--pa-altura', rodape.offsetHeight + 'px');
    }).observe(rodape);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
