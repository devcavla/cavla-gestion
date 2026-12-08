import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";

export type ActionState = { error?: string; ok?: string } | undefined;

export class UserError extends Error {}

/** Ejecuta una server action devolviendo errores legibles al formulario (sin filtrar detalles internos). */
export async function run(fn: () => Promise<string | void>): Promise<ActionState> {
  try {
    const ok = await fn();
    return { ok: ok ?? "Guardado" };
  } catch (e) {
    return actionError(e);
  }
}

/** Traduce una excepción al mensaje que ve el formulario. Para acciones con estado propio (vistas previas). */
export function actionError(e: unknown): { error: string } {
  unstable_rethrow(e); // deja pasar redirect()/notFound()
  if (e instanceof ZodError) return { error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" · ") };
  if (e instanceof UserError) return { error: e.message };
  if (e instanceof Error && e.message === "No autorizado") return { error: "No tenés permiso para esta acción" };
  if (typeof e === "object" && e && "code" in e && (e as { code: string }).code === "P2002") return { error: "Ya existe un registro con ese valor único (DNI, email o número)" };
  console.error(e);
  return { error: "Error inesperado" };
}
