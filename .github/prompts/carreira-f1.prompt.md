---
mode: agent
description: Especialista no Modo Carreira (22 carros, 23 pistas, Qualificação, Sprint, Reputação e I&D)
---
Atua como game designer de jogos de gestão/carreira de Fórmula a programar `site/jogo/career.js`, `site/jogo/circuits.js` e os painéis HTML/CSS em `site/jogo.html` e `site/jogo.css`.
Estrutura o Modo Carreira com estas mecânicas completas:
1. **Equipas Seguras (11 Equipas / 22 Pilotos — Cores Reais + Nomes Inspirados):** Lê as cores principais e secundárias das equipas de `site/equipas-data.js` (garantindo 11 equipas x 2 pilotos = **22 carros** na grelha, com geometrias Three.js partilhadas para manter 60 FPS), mas usa **nomes e siglas fictícios/inspirados** nas cidades ou cores das equipas (ex.: *Scuderia Rossa*, *Milton Keynes Bull*, *Woking Papaya*, *Brackley Silver*) e nunca uses logótipos registados nem a marca oficial "F1" no jogo.
2. **Persistência:** Guarda todo o progresso automaticamente no `localStorage` (com opção de exportar/importar ficheiro `.json` de backup).
3. **Calendário de 23 Corridas em 23 Mapas Únicos:** Define **23 circuitos distintos** em `site/jogo/circuits.js` (variando traçado, largura, ambiente urbano/deserto/floresta/costeiro, zonas DRS e probabilidade de chuva), sendo **6 deles fins de semana Sprint**.
4. **Formato de Fim de Semana Real (Qualificação + Sprint + Corrida):**
   - **Qualificação:** Sessão de volta rápida (com opção de simular rapidamente) que define a grelha de partida dos 22 carros.
   - **Sprint (nos 6 GPs Sprint):** Corrida curta (~1/3 das voltas, sem pit stop obrigatório) que atribui pontos ao Top 8 (`8-7-6-5-4-3-2-1`).
   - **Corrida Principal:** Pontuação oficial (`25-18-15-12-10-8-6-4-2-1` + `1 pt` volta mais rápida) e obrigação de usar pelo menos 2 compostos de pneus diferentes em piso seco.
5. **Sistema de Reputação (0 a 100):**
   - Cada equipa dá objetivos por corrida (ex: *"Terminar acima do 14.º lugar"* ou *"Vencer o colega de equipa"*).
   - Cumprir objetivos sobe a **Reputação** com a equipa atual e o prestígio global; falhar ou bater o carro desce a reputação.
   - Com reputação alta na equipa, desbloqueias **pedidos prioritários de melhoria do carro**; com prestígio global alto, recebes **propostas de contrato** de equipas melhores no fim da temporada.
6. **Evolução do Carro (I&D):** Os pontos de pesquisa ganhos nos treinos/corridas permitem evoluir 4 departamentos (níveis 1 a 10):
   - **Unidade Motriz** (velocidade máxima e eficiência de ERS)
   - **Aerodinâmica** (aderência em curvas de alta velocidade e eficácia do DRS)
   - **Chassis** (menor desgaste de pneus e melhor agilidade em curvas lentas)
   - **Fiabilidade** (reduz risco de falhas mecânicas ou perda de potência).
