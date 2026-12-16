---
mode: agent
description: Gerador de efeitos sonoros procedurais (motor, chuva, pit stop) via Web Audio API
---
Atua como especialista em áudio procedural para jogos web usando apenas a **Web Audio API** nativa (sem ficheiros `.mp3` ou `.wav` externos).
Ao criar ou editar `site/jogo/audio.js` (e ligá-lo a `main.js`):
1. **Motor Dinâmico:** Usa osciladores (`sawtooth` + `triangle` com filtro `lowpass`) cuja frequência base e volume reagem em tempo real às RPM e aceleração do carro do jogador.
2. **Efeitos de Pista e Estratégia:** Cria sintetizadores curtos para:
   - Ativação de DRS / ERS (som futurista suave)
   - Alerta de rádio / entrada nas boxes (duplo bip estilo F1)
   - Pistola pneumática no Pit Stop (rajada rápida de ruído filtrado)
   - Chuva / derrapagem fora de pista (ruído branco filtrado).
3. **Regra de Browser:** Inicializa ou retoma o `AudioContext` apenas após a primeira interação do utilizador (clique ou tecla) e inclui sempre um botão visível de **Mudo / Som** no HUD.
