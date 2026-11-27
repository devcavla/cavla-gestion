import { z } from "zod";

// Helpers para parsear FormData: "" → undefined/null
export const optStr = z.preprocess((v) => (v == null || (typeof v === "string" && v.trim() === "") ? undefined : typeof v === "string" ? v.trim() : v), z.string().max(2000).optional());
export const reqStr = (max = 200) => z.string().trim().min(1, "Requerido").max(max);
export const optDate = z.preprocess((v) => (v === "" || v == null ? undefined : new Date(`${v}T00:00:00Z`)), z.date().optional());
export const optInt = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().optional());
export const optNum = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().nonnegative().optional());
export const checkbox = z.preprocess((v) => v === "on" || v === "true", z.boolean());
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora HH:MM");

export function obj(fd: FormData) {
  return Object.fromEntries(fd.entries());
}
export function lines(v: FormDataEntryValue | null) {
  return String(v ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
}
