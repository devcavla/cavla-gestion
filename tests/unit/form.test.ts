import { describe, it, expect } from "vitest";
import { optStr, optDate, optInt, checkbox, time, lines } from "@/lib/form";

describe("helpers de formularios", () => {
  it("optStr: vacío → undefined, recorta espacios", () => {
    expect(optStr.parse("")).toBeUndefined();
    expect(optStr.parse("  hola ")).toBe("hola");
  });
  it("optDate", () => {
    expect(optDate.parse("")).toBeUndefined();
    expect(optDate.parse("2026-01-02")?.toISOString()).toBe("2026-01-02T00:00:00.000Z");
  });
  it("optInt rechaza decimales", () => {
    expect(optInt.parse("")).toBeUndefined();
    expect(optInt.parse("12")).toBe(12);
    expect(() => optInt.parse("1.5")).toThrow();
  });
  it("checkbox", () => {
    expect(checkbox.parse("on")).toBe(true);
    expect(checkbox.parse(null)).toBe(false);
  });
  it("hora HH:MM", () => {
    expect(time.parse("09:30")).toBe("09:30");
    expect(() => time.parse("24:00")).toThrow();
    expect(() => time.parse("9:30")).toThrow();
  });
  it("lines: una por renglón sin vacíos", () => {
    expect(lines("Nivel 1\n\n Nivel 2 \n")).toEqual(["Nivel 1", "Nivel 2"]);
  });
});
