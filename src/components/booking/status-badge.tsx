const MAP: Record<string, [string, string]> = {
  REQUESTED: ["Solicitada · a confirmar", "badge-accent"],
  PENDING_PAYMENT: ["Pendiente de pago", "badge-accent"],
  CONFIRMED: ["Confirmada", "badge-ok"],
  CHECKED_IN: ["En curso", "badge-ok"],
  COMPLETED: ["Finalizada", ""],
  CANCELLED: ["Cancelada", "badge-danger"],
  EXPIRED: ["Vencida (sin pago)", "badge-danger"],
  NO_SHOW: ["No se presentó", "badge-danger"],
};
export function StatusBadge({ status }: { status: string }) {
  const [label, cls] = MAP[status] ?? [status, ""];
  return <span className={`badge ${cls}`}>{label}</span>;
}
export const STATUS_LABEL = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, v[0]]));
