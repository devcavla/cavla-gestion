import { displayDay } from "./dates";

export type EnrollGroup = { active: boolean; selfEnroll: boolean; enrollFrom: Date | null; enrollTo: Date | null };
export type EnrollState = {
  state: "ABIERTA" | "PROXIMA" | "CERRADA" | "SIN_PORTAL";
  /** Texto que ve el socio */
  label: string;
  open: boolean;
};

/**
 * Período de inscripción de un grupo. El club lo abre y lo cierra por fecha;
 * sin fechas, con la casilla tildada, queda abierto hasta que la destilden.
 * Las dos fechas son inclusive y se comparan por día.
 */
export function enrollState(g: EnrollGroup, today: Date): EnrollState {
  if (!g.active || !g.selfEnroll) return { state: "SIN_PORTAL", label: "No toma inscripciones por el portal", open: false };
  if (g.enrollFrom && today < g.enrollFrom) {
    return { state: "PROXIMA", label: `Las inscripciones abren el ${displayDay(g.enrollFrom)}`, open: false };
  }
  if (g.enrollTo && today > g.enrollTo) {
    return { state: "CERRADA", label: `Las inscripciones cerraron el ${displayDay(g.enrollTo)}`, open: false };
  }
  return {
    state: "ABIERTA",
    label: g.enrollTo ? `Inscripción abierta hasta el ${displayDay(g.enrollTo)}` : "Inscripción abierta",
    open: true,
  };
}
