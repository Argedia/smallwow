export const HISTORY_KEY = "smallwow.consultations.v1";

export function pairKey(pair) {
  return `${pair.raceId}:${pair.powerId}`;
}

export function validateHistory(value, entities) {
  if (
    !value ||
    value.version !== 1 ||
    !Array.isArray(value.pairs) ||
    value.pairs.length > 320
  ) {
    throw new Error("Historial de consultas inválido.");
  }
  const has = (id, kind) =>
    entities.some((entity) => entity.id === id && entity.kind === kind);
  const pairs = value.pairs.map((pair) => {
    if (!pair || !has(pair.raceId, "race") || !has(pair.powerId, "power")) {
      throw new Error("La consulta contiene una raza o un poder desconocido.");
    }
    return { raceId: pair.raceId, powerId: pair.powerId };
  });
  return {
    version: 1,
    pairs: pairs.filter(
      (pair, index) =>
        pairs.findIndex((other) => pairKey(other) === pairKey(pair)) === index,
    ),
  };
}

export function rememberPair(history, pair) {
  return {
    version: 1,
    pairs: [
      { raceId: pair.raceId, powerId: pair.powerId },
      ...history.pairs.filter(
        (previous) => pairKey(previous) !== pairKey(pair),
      ),
    ],
  };
}

export function forgetPair(history, key) {
  return {
    version: 1,
    pairs: history.pairs.filter((pair) => pairKey(pair) !== key),
  };
}

export const normalize = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
