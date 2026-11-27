// Reglas de reserva PURAS (sin DB) → testeables. Argentina no tiene horario de verano: UTC-3 fijo.
import { addDays } from "../dates";

export type FacilitySettings = {
  cutoffHour: number; // hora AR límite del día hábil anterior (Dormilón: 13)
  openNextMonthDay: number; // día del mes en que se habilita el mes siguiente (Dormilón: 15)
  holdHours: number; // retención del cupo sin pago
  minorAge: number; // menores de esta edad no abonan
  holidays: string[]; // feriados YYYY-MM-DD (no son días hábiles)
};

export const DEFAULT_SETTINGS: FacilitySettings = { cutoffHour: 13, openNextMonthDay: 15, holdHours: 24, minorAge: 10, holidays: [] };

export function readSettings(raw: unknown): FacilitySettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<FacilitySettings>;
  return { ...DEFAULT_SETTINGS, ...o, holidays: Array.isArray(o.holidays) ? o.holidays.map(String) : [] };
}

const AR_OFFSET_H = 3;
/** Día calendario en Argentina (00:00 UTC de ese día) para un instante */
export function arDay(now: Date): Date {
  const t = new Date(now.getTime() - AR_OFFSET_H * 3600000);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
}

export function isBusinessDay(day: Date, s: FacilitySettings) {
  const dow = day.getUTCDay();
  return dow !== 0 && dow !== 6 && !s.holidays.includes(day.toISOString().slice(0, 10));
}

/** Límite para reservar `day`: a las cutoffHour (AR) del último día hábil anterior. */
export function cutoffFor(day: Date, s: FacilitySettings): Date {
  let prev = addDays(day, -1);
  for (let i = 0; i < 15 && !isBusinessDay(prev, s); i++) prev = addDays(prev, -1);
  return new Date(prev.getTime() + (s.cutoffHour + AR_OFFSET_H) * 3600000);
}

/** Último día habilitado: fin del mes en curso, o del siguiente a partir del día openNextMonthDay. */
export function lastBookableDay(now: Date, s: FacilitySettings): Date {
  const today = arDay(now);
  const monthsAhead = today.getUTCDate() >= s.openNextMonthDay ? 2 : 1;
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + monthsAhead, 0));
}

export type WindowCheck = { ok: true } | { ok: false; reason: string };

export function checkBookingWindow(day: Date, now: Date, s: FacilitySettings): WindowCheck {
  if (day < arDay(now)) return { ok: false, reason: "La fecha ya pasó" };
  if (day > lastBookableDay(now, s)) return { ok: false, reason: `Esa fecha todavía no está habilitada (se habilita el día ${s.openNextMonthDay} del mes anterior)` };
  if (now >= cutoffFor(day, s)) return { ok: false, reason: `Las reservas para esa fecha cerraron (hasta las ${s.cutoffHour} h del día hábil anterior)` };
  return { ok: true };
}

/** Hasta cuándo se retiene el cupo sin pagar: holdHours, pero nunca después del corte. */
export function holdUntil(now: Date, day: Date, s: FacilitySettings): Date {
  const h = new Date(now.getTime() + s.holdHours * 3600000);
  const c = cutoffFor(day, s);
  return h < c ? h : c;
}

// ───────── Precios ─────────
export type PriceCategory = "SOCIO" | "NO_SOCIO" | "MENOR_SOCIO" | "MENOR_NO_SOCIO";
export type Affiliation = "CAVLA" | "CAB" | "NINGUNA";

export type GuestIn = { fullName: string; dni: string; isMinor: boolean; affiliation: Affiliation };
export type ResolvedGuest = GuestIn & { memberId: string | null; isMember: boolean; verified: boolean; category: PriceCategory };

/**
 * La condición de socio CAVLA la decide el SERVIDOR cruzando el DNI con el padrón de socios ACTIVOS,
 * no lo que declare el usuario. CAB se acepta con tarifa socio pero queda "a verificar" por el staff.
 */
export function resolveGuest(g: GuestIn, activeMemberIdByDni: Map<string, string>): ResolvedGuest {
  const memberId = activeMemberIdByDni.get(g.dni) ?? null;
  let affiliation: Affiliation = g.affiliation;
  let isMember = false;
  let verified = false;
  if (memberId) { affiliation = "CAVLA"; isMember = true; verified = true; }
  else if (g.affiliation === "CAB") { isMember = true; verified = false; }
  else affiliation = "NINGUNA"; // declaró CAVLA pero no figura activo → tarifa no socio
  const category: PriceCategory = g.isMinor ? (isMember ? "MENOR_SOCIO" : "MENOR_NO_SOCIO") : isMember ? "SOCIO" : "NO_SOCIO";
  return { ...g, affiliation, memberId, isMember, verified, category };
}

export const CATEGORY_LABEL: Record<PriceCategory, string> = {
  SOCIO: "Socio (CAVLA/CAB)",
  NO_SOCIO: "No socio",
  MENOR_SOCIO: "Menor (socio)",
  MENOR_NO_SOCIO: "Menor",
};

export type QuoteLine = { category: PriceCategory; description: string; quantity: number; unitPrice: number; subtotal: number };

export function quote(guests: ResolvedGuest[], nights: number, rates: Partial<Record<PriceCategory, number>>) {
  const lines: QuoteLine[] = [];
  for (const cat of ["SOCIO", "NO_SOCIO", "MENOR_SOCIO", "MENOR_NO_SOCIO"] as PriceCategory[]) {
    const n = guests.filter((g) => g.category === cat).length;
    if (!n) continue;
    const unit = rates[cat];
    if (unit === undefined) throw new Error(`Falta tarifa ${cat}`);
    lines.push({ category: cat, description: `${CATEGORY_LABEL[cat]} × ${nights} noche${nights > 1 ? "s" : ""}`, quantity: n * nights, unitPrice: unit, subtotal: unit * n * nights });
  }
  return { lines, total: lines.reduce((a, l) => a + l.subtotal, 0) };
}

/** El código del candado sólo se muestra a la reserva confirmada, con trekking validado y ya liberado. */
export function visibleAccessCode(b: { status: string; trekkingOk: boolean; codeReleasedAt: Date | null; accessCode: string | null }) {
  return (b.status === "CONFIRMED" || b.status === "CHECKED_IN") && b.trekkingOk && b.codeReleasedAt && b.accessCode ? b.accessCode : null;
}

/** Superposición de franjas horarias "HH:MM" (sin horario = día completo) */
export function timesOverlap(a: { startTime: string | null; endTime: string | null }, b: { startTime: string | null; endTime: string | null }) {
  const s1 = a.startTime ?? "00:00", e1 = a.endTime ?? "23:59";
  const s2 = b.startTime ?? "00:00", e2 = b.endTime ?? "23:59";
  return s1 < e2 && s2 < e1;
}

// ───────── Rampa ─────────
export type RampSettings = { openTime: string; closeTime: string; slotMinutes: number; minLeadHours: number; confirmHours: number };
export const DEFAULT_RAMP: RampSettings = { openTime: "08:00", closeTime: "19:00", slotMinutes: 15, minLeadHours: 24, confirmHours: 72 };

export function readRampSettings(raw: unknown): RampSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<RampSettings>;
  return { ...DEFAULT_RAMP, ...o };
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Turnos del día: [{start, end}] cada slotMinutes entre apertura y cierre */
export function rampSlots(s: RampSettings) {
  const out: { start: string; end: string }[] = [];
  for (let m = toMin(s.openTime); m + s.slotMinutes <= toMin(s.closeTime); m += s.slotMinutes) out.push({ start: toTime(m), end: toTime(m + s.slotMinutes) });
  return out;
}

export function addMinutes(t: string, minutes: number) {
  return toTime(toMin(t) + minutes);
}

/** ¿El turno está dentro del horario y alineado a la grilla? */
export function isValidSlot(start: string, s: RampSettings) {
  return rampSlots(s).some((x) => x.start === start);
}
