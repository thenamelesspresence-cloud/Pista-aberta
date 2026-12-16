# Regras Gerais e Economia de Créditos — Pit Wall (Pista Aberta)

## 1. Economia Máxima de Pedidos e Contexto (Obrigatório)
- **Executa numa só resposta:** Nunca pares a meio para fazer perguntas de confirmação ou pedir para escolher entre opções; escolhe a opção mais segura e implementa logo.
- **Lê apenas o estritamente necessário:** Nunca pesquises nem abras ficheiros fora de `site/jogo.html`, `site/jogo.css`, `site/jogo/*`, `site/navbar.js` e `site/equipas-data.js` (nunca toques em `live.js`, `calendario.js` ou `resultados.js`).
- **Sé direto:** Não escrevas introduções longas nem resumos extensos após editar os ficheiros — diz apenas em 2 ou 3 linhas o que foi alterado e como testar.
- **Edições cirúrgicas:** Altera apenas as funções/secções necessárias em vez de reescrever ficheiros completos.

## 2. Identidade Visual, 3D e Regras do Projeto
- Responde sempre em **Português de Portugal (pt-PT)**.
- Código 100% estático (**HTML5, CSS3, JS ES Modules + Three.js via CDN gratuita**) compatível com GitHub Pages e Vercel, sem dependências pagas nem modelos 3D externos pesados (usa geometrias 3D procedurais Low-Poly).
- **Caminhos e Módulos:** Usa sempre caminhos relativos (`./jogo/main.js`, `estilo.css`) em vez de caminhos começados por `/` para funcionar tanto no GitHub Pages como no Vercel, e garante que os `export`/`import` entre `site/jogo/*.js` coincidem exatamente.
- Mantém o tema escuro do `site/estilo.css` (`--team: #E10600`, `--bg: #0B0D10`, `--panel: #14181D`, `--panel2: #1B2128`, `--ink: #F2F4F6`, `--muted: #9AA4AE`, `--line: #262E36`) e as fontes `Archivo` e `Inter`.
- **Direitos de Autor:** Usa as cores das equipas de `site/equipas-data.js`, mas usa sempre nomes e siglas fictícios/inspirados, sem logótipos registados nem a marca oficial "F1".
