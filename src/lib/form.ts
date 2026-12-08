import { z } from "zod";

/**
 * Topes de longitud del texto que carga la gente. Un solo estándar para todo el sistema:
 * el formulario corta con maxLength y el servidor vuelve a validar (nunca se confía en el navegador).
 */
export const LIMITS = {
  short: 200, // nombres, títulos, etiquetas
  line: 500, // direcciones, enlaces, bajadas de un renglón
  text: 1500, // descripciones, notas, motivos: el estándar para texto largo
  doc: 5000, // documentos: política de becas, estatuto, reglamentos
} as const;

// Helpers para parsear FormData: "" → undefined/null
export const optStr = z.preprocess((v) => (v == null || (typeof v === "string" && v.trim() === "") ? undefined : typeof v === "string" ? v.trim() : v), z.string().max(LIMITS.text, `Máximo ${LIMITS.text} caracteres`).optional());
export const reqStr = (max: number = LIMITS.short) => z.string().trim().min(1, "Requerido").max(max, `Máximo ${max} caracteres`);
/** Texto largo opcional con tope propio (ej. un documento) */
export const optLong = (max: number = LIMITS.doc) => z.preprocess((v) => (v == null || (typeof v === "string" && v.trim() === "") ? undefined : typeof v === "string" ? v.trim() : v), z.string().max(max, `Máximo ${max} caracteres`).optional());
export const optDate = z.preprocess((v) => (v === "" || v == null ? undefined : new Date(`${v}T00:00:00Z`)), z.date().optional());
export const optInt = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().optional());
export const optNum = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().nonnegative().optional());
export const checkbox = z.preprocess((v) => v === "on" || v === "true", z.boolean());
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora HH:MM");

export function obj(fd: FormData) {
  return Object.fromEntries(fd.entries());
}
export function lines(v: FormDataEntryValue | null, max = 50) {
  return String(v ?? "").split("\n").map((s) => s.trim().slice(0, LIMITS.short)).filter(Boolean).slice(0, max);
}
