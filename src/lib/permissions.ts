// Catálogo de permisos. Los roles guardan un subconjunto; ADMIN tiene "*".
export const PERMISSIONS = {
  "users.manage": "Gestionar usuarios y roles",
  "audit.read": "Ver auditoría",
  "activities.manage": "Configurar áreas/actividades",
  "activities.files": "Subir y borrar documentos del área (acuerdos, reglamentos)",
  "staff.read": "Ver profesores e instructores",
  "staff.manage": "Editar profesores e instructores",
  "members.read": "Ver socios",
  "members.manage": "Editar socios",
  "members.files": "Documentación sensible de socios (DNI, apto médico)",
  "schedules.read": "Ver grupos y horarios",
  "schedules.manage": "Editar grupos y horarios",
  "attendance.take": "Tomar asistencia (presentes)",
  "inventory.read": "Ver inventario",
  "inventory.manage": "Gestionar inventario, movimientos y préstamos",
  "facilities.manage": "Configurar instalaciones, unidades y tarifas",
  "bookings.read": "Ver reservas",
  "bookings.manage": "Crear/modificar reservas y check-in",
  "payments.manage": "Registrar pagos y reintegros",
  "finance.read": "Ver la caja y los reportes económicos",
  "finance.manage": "Cargar y anular movimientos de caja",
  "budget.approve": "Aprobar y cerrar presupuestos anuales",
  "files.upload": "Subir archivos",
  "club.manage": "Editar los datos institucionales, el estatuto y las fotos",
  "scholarships.manage": "Becas: convocatorias y resolución de solicitudes",
  "events.manage": "Crear eventos del club y gestionar voluntarios",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export function can(perms: string[], p: Permission) {
  return perms.includes("*") || perms.includes(p);
}

/** Anti-escalada: sólo se pueden otorgar permisos que uno ya tiene ("*" sólo lo otorga "*"). */
export function canGrant(actor: string[], perms: string[]) {
  if (actor.includes("*")) return true;
  return perms.every((p) => p !== "*" && actor.includes(p));
}

/** Alcance: un actor limitado a áreas sólo puede otorgar un subconjunto NO vacío de sus áreas. */
export function canGrantScopes(actorScopes: string[] | undefined, scopes: string[]) {
  if (!actorScopes) return true;
  return scopes.length > 0 && scopes.every((s) => actorScopes.includes(s));
}

// Roles por defecto (el seed los crea; luego se editan desde el backoffice)
export const DEFAULT_ROLES: { key: string; name: string; description: string; permissions: string[] }[] = [
  { key: "ADMIN", name: "Administrador", description: "Acceso total", permissions: ["*"] },
  {
    key: "COORDINADOR",
    name: "Coordinador de área",
    description: "Profesores, grupos, horarios, asistencia e inventario de sus áreas",
    permissions: ["staff.read", "staff.manage", "schedules.read", "schedules.manage", "attendance.take", "members.read", "inventory.read", "inventory.manage", "events.manage", "files.upload", "activities.files"],
  },
  {
    key: "PROFESOR",
    name: "Profesor / Instructor",
    description: "Ve sus grupos y horarios, toma asistencia y consulta el inventario de su área",
    permissions: ["schedules.read", "attendance.take", "inventory.read"],
  },
  {
    key: "TESORERIA",
    name: "Tesorería",
    description: "Caja: ingresos, egresos, cuentas y reportes económicos",
    permissions: ["finance.read", "finance.manage", "budget.approve", "bookings.read", "payments.manage", "members.read", "inventory.read", "files.upload"],
  },
  {
    key: "ADMINISTRATIVO",
    name: "Administración / Secretaría",
    description: "Socios, reservas y pagos",
    permissions: ["members.read", "members.manage", "members.files", "bookings.read", "bookings.manage", "payments.manage", "schedules.read", "staff.read", "inventory.read", "finance.read", "club.manage", "events.manage", "files.upload", "activities.files", "scholarships.manage"],
  },
  {
    key: "RESERVAS",
    name: "Gestión de reservas",
    description: "Reservas de refugio/Barlovento: validar pagos, registro de trekking, códigos, check-in",
    permissions: ["bookings.read", "bookings.manage", "payments.manage", "members.read", "files.upload"],
  },
  {
    key: "PORTERIA",
    name: "Portería Barlovento / Refugio",
    description: "Venta de ingresos, check-in y consulta de reservas",
    permissions: ["bookings.read", "bookings.manage", "payments.manage", "members.read", "inventory.read"],
  },
  { key: "SOCIO", name: "Socio", description: "Acceso al portal de socios", permissions: [] },
];
