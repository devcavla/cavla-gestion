import { describe, it, expect } from "vitest";
import { parseDay, fmtDay, addDays, nightsBetween } from "@/lib/dates";

describe("fechas de calendario", () => {
  it("parse/format ida y vuelta sin corrimiento de zona", () => {
    expect(fmtDay(parseDay("2026-07-15"))).toBe("2026-07-15");
  });
  it("rechaza formatos inválidos", () => {
    expect(() => parseDay("15/07/2026")).toThrow();
    expect(() => parseDay("2026-7-1")).toThrow();
  });
  it("noches entre fechas, cruzando fin de mes", () => {
    expect(nightsBetween(parseDay("2026-07-30"), parseDay("2026-08-02"))).toBe(3);
  });
  it("addDays", () => {
    expect(fmtDay(addDays(parseDay("2026-12-31"), 1))).toBe("2027-01-01");
  });
});
