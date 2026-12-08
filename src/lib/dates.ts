// Fechas "de calendario" se guardan como 00:00 UTC del día (sin zona) para evitar corrimientos.
export function parseDay(s: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new Error("Fecha inválida");
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}
export function fmtDay(d: Date) {
  return d.toISOString().slice(0, 10);
}
export function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86400000);
}
export function nightsBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}
export function todayAR(): Date {
  // Fecha local Argentina (UTC-3)
  const now = new Date(Date.now() - 3 * 3600000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
export function displayDay(d: Date) {
  return d.toLocaleDateString("es-AR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
}
export const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export function money(v: unknown) {
  return Number(v ?? 0).toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
}

/** Edad cumplida al día de hoy (para las listas de alumnos). */
export function age(birthDate: Date) {
  const t = new Date();
  let a = t.getUTCFullYear() - birthDate.getUTCFullYear();
  const m = t.getUTCMonth() - birthDate.getUTCMonth();
  if (m < 0 || (m === 0 && t.getUTCDate() < birthDate.getUTCDate())) a--;
  return a;
}
