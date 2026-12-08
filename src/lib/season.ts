import { arDay } from "./booking/rules";

/** Temporada náutica: va de un verano al siguiente (ej. "2026/27"). Julio marca el corte. */
export function currentSeason(today = arDay(new Date())) {
  const y = today.getUTCMonth() >= 6 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
  return `${y}/${String(y + 1).slice(2)}`;
}
