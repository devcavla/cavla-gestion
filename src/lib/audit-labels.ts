// Traducción de las acciones de auditoría a algo que se entienda sin ser programador.

export type AuditCategory = "sesiones" | "reservas" | "pagos" | "personas" | "inventario" | "config";

export const CATEGORY_LABEL: Record<AuditCategory, string> = {
  sesiones: "Ingresos y contraseñas",
  reservas: "Reservas",
  pagos: "Pagos",
  personas: "Socios y profesores",
  inventario: "Inventario",
  config: "Configuración y permisos",
};

type Def = { label: string; cat: AuditCategory; warn?: boolean };

const ACTIONS: Record<string, Def> = {
  "auth.login": { label: "Inició sesión", cat: "sesiones" },
  "auth.logout": { label: "Cerró sesión", cat: "sesiones" },
  "auth.login_failed": { label: "Intento de ingreso fallido", cat: "sesiones", warn: true },
  "auth.password_change": { label: "Cambió su contraseña", cat: "sesiones" },

  "booking.create": { label: "Creó una reserva", cat: "reservas" },
  "booking.ramp_request": { label: "Solicitó turno de rampa", cat: "reservas" },
  "booking.ramp_confirm": { label: "Confirmó el turno de rampa", cat: "reservas" },
  "booking.ramp_extra": { label: "Cargó excedente de maniobra", cat: "reservas" },
  "booking.parcel_assign": { label: "Asignó una parcela", cat: "reservas" },
  "booking.trekking_ok": { label: "Validó el registro de trekking", cat: "reservas" },
  "booking.trekking_undo": { label: "Marcó el trekking como pendiente", cat: "reservas" },
  "booking.insurance_ok": { label: "Validó el seguro", cat: "reservas" },
  "booking.insurance_undo": { label: "Marcó el seguro como pendiente", cat: "reservas" },
  "booking.code_release": { label: "Liberó el código del candado", cat: "reservas", warn: true },
  "booking.guest_verify": { label: "Verificó un socio CAB", cat: "reservas" },
  "booking.customer_upload_pago": { label: "El titular subió el comprobante de pago", cat: "reservas" },
  "booking.customer_upload_trekking": { label: "El titular subió el registro de trekking", cat: "reservas" },
  "booking.customer_upload_seguro": { label: "El titular subió la póliza de seguro", cat: "reservas" },
  "booking.customer_cancel": { label: "El titular canceló la reserva", cat: "reservas", warn: true },
  "booking.status_confirmed": { label: "Confirmó la reserva", cat: "reservas" },
  "booking.status_checked_in": { label: "Registró el ingreso (check-in)", cat: "reservas" },
  "booking.status_completed": { label: "Finalizó la reserva", cat: "reservas" },
  "booking.status_cancelled": { label: "Canceló la reserva", cat: "reservas", warn: true },
  "booking.status_no_show": { label: "Marcó que no se presentó", cat: "reservas", warn: true },
  "booking.status_pending_payment": { label: "Reactivó la reserva", cat: "reservas" },

  "payment.register": { label: "Registró un pago", cat: "pagos", warn: true },
  "payment.approve": { label: "Aprobó un pago", cat: "pagos", warn: true },
  "payment.reject": { label: "Rechazó un pago", cat: "pagos", warn: true },
  "payment.mp_approved": { label: "Mercado Pago: pago aprobado", cat: "pagos" },
  "payment.mp_rejected": { label: "Mercado Pago: pago rechazado", cat: "pagos" },
  "payment.mp_refunded": { label: "Mercado Pago: pago reintegrado", cat: "pagos", warn: true },
  "payment.mp_pending": { label: "Mercado Pago: pago pendiente", cat: "pagos" },
  "payment.mp_cancelled": { label: "Mercado Pago: pago cancelado", cat: "pagos" },

  "member.create": { label: "Dio de alta un socio", cat: "personas" },
  "member.update": { label: "Editó un socio", cat: "personas" },
  "staff.create": { label: "Dio de alta un profesor", cat: "personas" },
  "staff.update": { label: "Editó un profesor", cat: "personas" },
  "staff.activity_save": { label: "Actualizó la ficha del profesor en un área", cat: "personas" },
  "staff.activity_remove": { label: "Quitó al profesor de un área", cat: "personas" },
  "enrollment.create": { label: "Inscribió un socio en un grupo", cat: "personas" },
  "enrollment.delete": { label: "Dio de baja a un socio de un grupo", cat: "personas" },
  "attendance.save": { label: "Tomó asistencia", cat: "personas" },
  "file.upload": { label: "Subió un archivo", cat: "personas" },
  "file.delete": { label: "Borró un archivo", cat: "personas", warn: true },

  "inventory.create": { label: "Dio de alta un ítem", cat: "inventario" },
  "inventory.update": { label: "Editó un ítem", cat: "inventario" },
  "inventory.alta": { label: "Ingreso de stock", cat: "inventario" },
  "inventory.baja": { label: "Baja de stock", cat: "inventario", warn: true },
  "inventory.ajuste": { label: "Ajuste por conteo", cat: "inventario" },
  "inventory.lend": { label: "Prestó equipamiento", cat: "inventario" },
  "inventory.return": { label: "Registró una devolución", cat: "inventario" },

  "user.create": { label: "Creó un usuario", cat: "config", warn: true },
  "user.update": { label: "Editó un usuario", cat: "config", warn: true },
  "role.create": { label: "Creó un rol", cat: "config", warn: true },
  "role.update": { label: "Cambió los permisos de un rol", cat: "config", warn: true },
  "activity.create": { label: "Creó un área", cat: "config" },
  "activity.update": { label: "Editó un área", cat: "config" },
  "group.create": { label: "Creó un grupo", cat: "config" },
  "group.update": { label: "Editó un grupo", cat: "config" },
  "slot.create": { label: "Agregó un horario", cat: "config" },
  "slot.delete": { label: "Quitó un horario", cat: "config" },
  "facility.update": { label: "Cambió la configuración de una instalación", cat: "config" },
  "facility.access_code_change": { label: "Cambió el código del candado", cat: "config", warn: true },
  "facility.blackout_add": { label: "Agregó un cierre", cat: "config" },
  "facility.map_upload": { label: "Subió la imagen del mapa", cat: "config" },
  "facility.point_add": { label: "Agregó un punto de interés", cat: "config" },
  "rate.create": { label: "Cambió una tarifa", cat: "config", warn: true },
  "unit.place": { label: "Ubicó una unidad en el mapa", cat: "config" },
};

/** Prefijo → categoría, para acciones nuevas que todavía no estén en el diccionario */
const PREFIX: [string, AuditCategory][] = [
  ["auth.", "sesiones"], ["booking.", "reservas"], ["payment.", "pagos"],
  ["member.", "personas"], ["staff.", "personas"], ["enrollment.", "personas"], ["attendance.", "personas"], ["file.", "personas"],
  ["inventory.", "inventario"],
];

export function describeAction(action: string): Def {
  const known = ACTIONS[action];
  if (known) return known;
  const cat = PREFIX.find(([p]) => action.startsWith(p))?.[1] ?? "config";
  return { label: action, cat };
}

export const CATEGORY_PREFIXES: Record<AuditCategory, string[]> = {
  sesiones: ["auth."],
  reservas: ["booking."],
  pagos: ["payment."],
  personas: ["member.", "staff.", "enrollment.", "attendance.", "file."],
  inventario: ["inventory."],
  config: ["user.", "role.", "activity.", "group.", "slot.", "facility.", "rate.", "unit."],
};

/** `::ffff:127.0.0.1` → `127.0.0.1`; vacío → "—" */
export function cleanIp(ip: string | null) {
  if (!ip) return "—";
  return ip.replace(/^::ffff:/, "") || "—";
}

const FIELD: Record<string, string> = {
  code: "Código", total: "Total", amount: "Monto", method: "Medio", channel: "Canal", reason: "Motivo",
  status: "Estado", from: "Desde", roleKey: "Rol", active: "Activo", scopes: "Áreas", permissions: "Permisos",
  passwordReset: "Reseteo de contraseña", unit: "Parcela", day: "Día", date: "Fecha", start: "Hora",
  qty: "Cantidad", blocks: "Bloques", borrower: "Prestado a", initial: "Stock inicial", level: "Nivel",
  presentes: "Presentes", filename: "Archivo", activityId: "Área", rulesChanged: "Cambió el reglamento",
};

const money = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

/** JSON del log → texto corto y legible */
export function describeData(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  return Object.entries(data as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => {
      const name = FIELD[k] ?? k;
      if (typeof v === "boolean") return `${name}: ${v ? "sí" : "no"}`;
      if ((k === "total" || k === "amount") && typeof v === "number") return `${name}: ${money(v)}`;
      if (Array.isArray(v)) return `${name}: ${v.length}`;
      if (typeof v === "object") return null;
      return `${name}: ${v}`;
    })
    .filter(Boolean)
    .join(" · ");
}

/** Link a la ficha de la entidad afectada, si existe pantalla */
export function entityLink(entity: string, id: string | null): { href: string; label: string } | null {
  if (!id) return null;
  const map: Record<string, [string, string]> = {
    Booking: ["/admin/reservas/", "Reserva"],
    Member: ["/admin/socios/", "Socio"],
    Staff: ["/admin/profesores/", "Profesor"],
    ActivityGroup: ["/admin/horarios/", "Grupo"],
    InventoryItem: ["/admin/inventario/", "Ítem"],
    Activity: ["/admin/actividades/", "Área"],
  };
  const m = map[entity];
  return m ? { href: `${m[0]}${id}`, label: m[1] } : null;
}
