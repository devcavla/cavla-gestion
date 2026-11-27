import { describe, it, expect } from "vitest";
import { checkBookingWindow, cutoffFor, lastBookableDay, holdUntil, resolveGuest, quote, visibleAccessCode, timesOverlap, DEFAULT_SETTINGS as S } from "@/lib/booking/rules";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const ar = (s: string) => new Date(`${s}-03:00`); // hora local Argentina

describe("ventana de reserva del Dormilón", () => {
  it("sábado: corte el viernes 13 h (día hábil anterior)", () => {
    // 2026-12-05 es sábado → corte viernes 04/12 13:00 AR
    expect(cutoffFor(day("2026-12-05"), S).toISOString()).toBe(ar("2026-12-04T13:00:00").toISOString());
  });
  it("lunes: corte también el viernes 13 h", () => {
    expect(cutoffFor(day("2026-12-07"), S).toISOString()).toBe(ar("2026-12-04T13:00:00").toISOString());
  });
  it("feriado intermedio corre el corte al día hábil previo", () => {
    // martes 08/12 feriado → para el miércoles 09/12 el corte es el lunes 07/12 13 h
    expect(cutoffFor(day("2026-12-09"), { ...S, holidays: ["2026-12-08"] }).toISOString()).toBe(ar("2026-12-07T13:00:00").toISOString());
  });
  it("viernes 12:59 todavía se puede reservar el sábado; 13:00 ya no", () => {
    expect(checkBookingWindow(day("2026-12-05"), ar("2026-12-04T12:59:00"), S).ok).toBe(true);
    expect(checkBookingWindow(day("2026-12-05"), ar("2026-12-04T13:00:00"), S).ok).toBe(false);
  });
  it("el día 15 se habilita el mes siguiente", () => {
    expect(lastBookableDay(ar("2026-12-14T10:00:00"), S).toISOString().slice(0, 10)).toBe("2026-12-31");
    expect(lastBookableDay(ar("2026-12-15T10:00:00"), S).toISOString().slice(0, 10)).toBe("2027-01-31");
  });
  it("rechaza fechas no habilitadas y pasadas", () => {
    expect(checkBookingWindow(day("2027-01-10"), ar("2026-12-10T10:00:00"), S).ok).toBe(false);
    expect(checkBookingWindow(day("2026-12-01"), ar("2026-12-10T10:00:00"), S).ok).toBe(false);
  });
  it("la retención nunca supera el horario de corte", () => {
    const now = ar("2026-12-04T10:00:00");
    expect(holdUntil(now, day("2026-12-05"), S).toISOString()).toBe(ar("2026-12-04T13:00:00").toISOString());
  });
});

describe("precio y condición de socio (decide el servidor)", () => {
  const padron = new Map([["30111222", "m1"]]);
  it("DNI en el padrón activo → socio CAVLA verificado, aunque haya dicho 'no socio'", () => {
    const g = resolveGuest({ fullName: "A", dni: "30111222", isMinor: false, affiliation: "NINGUNA" }, padron);
    expect(g).toMatchObject({ affiliation: "CAVLA", isMember: true, verified: true, category: "SOCIO", memberId: "m1" });
  });
  it("dice 'socio CAVLA' pero no figura activo → paga no socio (anti-fraude)", () => {
    const g = resolveGuest({ fullName: "B", dni: "99999999", isMinor: false, affiliation: "CAVLA" }, padron);
    expect(g).toMatchObject({ affiliation: "NINGUNA", isMember: false, category: "NO_SOCIO" });
  });
  it("socio CAB → tarifa socio pero SIN verificar", () => {
    expect(resolveGuest({ fullName: "C", dni: "1234567", isMinor: false, affiliation: "CAB" }, padron)).toMatchObject({ category: "SOCIO", verified: false });
  });
  it("cotización Dormilón: 2 socios + 1 no socio + 1 menor = 75.000", () => {
    const gs = [
      resolveGuest({ fullName: "A", dni: "30111222", isMinor: false, affiliation: "CAVLA" }, padron),
      resolveGuest({ fullName: "B", dni: "1234567", isMinor: false, affiliation: "CAB" }, padron),
      resolveGuest({ fullName: "C", dni: "7654321", isMinor: false, affiliation: "NINGUNA" }, padron),
      resolveGuest({ fullName: "D", dni: "5555555", isMinor: true, affiliation: "NINGUNA" }, padron),
    ];
    expect(quote(gs, 1, { SOCIO: 15000, NO_SOCIO: 45000, MENOR_SOCIO: 0, MENOR_NO_SOCIO: 0 }).total).toBe(75000);
  });
});

describe("código del candado", () => {
  const base = { status: "CONFIRMED", trekkingOk: true, codeReleasedAt: new Date(), accessCode: "4821" };
  it("se ve con pago + trekking + liberado", () => expect(visibleAccessCode(base)).toBe("4821"));
  it("NO se ve sin trekking", () => expect(visibleAccessCode({ ...base, trekkingOk: false })).toBeNull());
  it("NO se ve si no fue liberado", () => expect(visibleAccessCode({ ...base, codeReleasedAt: null })).toBeNull());
  it("NO se ve pendiente de pago ni cancelada", () => {
    expect(visibleAccessCode({ ...base, status: "PENDING_PAYMENT" })).toBeNull();
    expect(visibleAccessCode({ ...base, status: "CANCELLED" })).toBeNull();
  });
});

describe("Barlovento: superposición de horarios en una parcela", () => {
  it("día completo choca con cualquier turno", () => expect(timesOverlap({ startTime: null, endTime: null }, { startTime: "10:00", endTime: "12:00" })).toBe(true));
  it("turnos consecutivos no chocan", () => expect(timesOverlap({ startTime: "10:00", endTime: "14:00" }, { startTime: "14:00", endTime: "19:00" })).toBe(false));
  it("turnos superpuestos chocan", () => expect(timesOverlap({ startTime: "10:00", endTime: "15:00" }, { startTime: "14:00", endTime: "19:00" })).toBe(true));
});

import { rampSlots, isValidSlot, addMinutes, DEFAULT_RAMP } from "@/lib/booking/rules";
describe("rampa: turnos", () => {
  it("turnos de 15 min de 08:00 a 19:00 → 44 turnos, el último 18:45–19:00", () => {
    const s = rampSlots(DEFAULT_RAMP);
    expect(s).toHaveLength(44);
    expect(s[0]).toEqual({ start: "08:00", end: "08:15" });
    expect(s.at(-1)).toEqual({ start: "18:45", end: "19:00" });
  });
  it("sólo acepta turnos alineados a la grilla y dentro del horario", () => {
    expect(isValidSlot("10:15", DEFAULT_RAMP)).toBe(true);
    expect(isValidSlot("10:20", DEFAULT_RAMP)).toBe(false);
    expect(isValidSlot("19:00", DEFAULT_RAMP)).toBe(false); // el último turno termina a las 19
  });
  it("la duración es configurable: con 30 min quedan 22 turnos", () => {
    expect(rampSlots({ ...DEFAULT_RAMP, slotMinutes: 30 })).toHaveLength(22);
  });
  it("addMinutes", () => expect(addMinutes("09:45", 30)).toBe("10:15"));
});

import { hoursBetween } from "@/lib/booking/engine";
describe("cancha: horas cobradas", () => {
  it("2 h exactas", () => expect(hoursBetween("17:00", "19:00")).toBe(2));
  it("redondea a la media hora hacia arriba", () => expect(hoursBetween("17:00", "18:10")).toBe(1.5));
});
