// Devolve o nome do piloto pronto a mostrar no site.
// Corrige "Andrea Kimi Antonelli" para "Kimi Antonelli".
function nomePiloto(piloto) {
  const nome = `${piloto.givenName} ${piloto.familyName}`;
  return nome === "Andrea Kimi Antonelli" ? "Kimi Antonelli" : nome;
}
