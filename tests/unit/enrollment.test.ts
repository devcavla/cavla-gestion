import { describe, it, expect } from "vitest";
import { enrollState } from "@/lib/enrollment";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const hoy = day("2026-12-10");
const base = { active: true, selfEnroll: true, enrollFrom: null, enrollTo: null };

describe("período de inscripción", () => {
  it("sin fechas y con la casilla tildada: abierta", () => {
    expect(enrollState(base, hoy)).toMatchObject({ state: "ABIERTA", open: true });
  });

  it("el grupo que no abrió inscripción por el portal nunca está abierto", () => {
    expect(enrollState({ ...base, selfEnroll: false }, hoy).open).toBe(false);
    expect(enrollState({ ...base, active: false }, hoy).open).toBe(false);
  });

  it("antes de la fecha de apertura: próxima, con la fecha a la vista", () => {
    const w = enrollState({ ...base, enrollFrom: day("2026-12-20") }, hoy);
    expect(w.state).toBe("PROXIMA");
    expect(w.open).toBe(false);
    expect(w.label).toContain("20/12/2026");
  });

  it("después del cierre: cerrada", () => {
    const w = enrollState({ ...base, enrollTo: day("2026-12-01") }, hoy);
    expect(w.state).toBe("CERRADA");
    expect(w.open).toBe(false);
    expect(w.label).toContain("01/12/2026");
  });

  it("las dos fechas son inclusive", () => {
    expect(enrollState({ ...base, enrollFrom: hoy, enrollTo: hoy }, hoy).open).toBe(true);
  });

  it("dentro del período avisa hasta cuándo", () => {
    const w = enrollState({ ...base, enrollFrom: day("2026-12-01"), enrollTo: day("2026-12-31") }, hoy);
    expect(w.open).toBe(true);
    expect(w.label).toContain("31/12/2026");
  });
});
