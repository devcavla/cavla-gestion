import "server-only";
import { db } from "./db";
import { enrollState } from "./enrollment";

export const APPLICATION_STATUS: Record<string, { label: string; cls: string; help: string }> = {
  PENDIENTE: { label: "Presentada", cls: "badge-accent", help: "La recibimos. La comisión la va a evaluar." },
  EN_EVALUACION: { label: "En evaluación", cls: "badge", help: "La estamos analizando. Puede que te pidamos algún dato más." },
  OTORGADA: { label: "Otorgada", cls: "badge-ok", help: "Te la otorgaron. Secretaría te explica cómo se aplica." },
  RECHAZADA: { label: "No otorgada", cls: "badge-danger", help: "Esta vez no pudo ser. Podés consultar en secretaría." },
  CANCELADA: { label: "Cancelada", cls: "badge", help: "La solicitud quedó sin efecto." },
};

/** Período de postulación de una convocatoria: mismo mecanismo que las inscripciones. */
export function scholarshipState(s: { published: boolean; openFrom: Date | null; openTo: Date | null }, today: Date) {
  return enrollState({ active: s.published, selfEnroll: true, enrollFrom: s.openFrom, enrollTo: s.openTo }, today);
}

/** Convocatorias publicadas, para el portal del socio. */
export function publishedScholarships() {
  return db.scholarship.findMany({
    where: { published: true },
    include: {
      activity: { select: { id: true, name: true, color: true } },
      _count: { select: { applications: { where: { status: "OTORGADA" } } } },
    },
    orderBy: [{ openFrom: "desc" }, { createdAt: "desc" }],
  });
}
