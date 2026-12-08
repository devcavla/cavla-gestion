import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcryptjs";
import { ctx, tokenFor, makeUser, fd } from "../helpers";

vi.mock("next/headers", async () => {
  const { ctx } = await import("../helpers");
  return {
    cookies: async () => ({ get: () => (ctx.token ? { value: ctx.token } : undefined), set: ctx.setCookie, delete: ctx.deleteCookie }),
    headers: async () => new Headers({ "x-forwarded-for": "10.0.0.1" }),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/s3", () => ({ putObject: vi.fn(async () => "k"), deleteObject: vi.fn(), MAX_FILE_BYTES: 10 * 1024 * 1024 }));

const db = vi.hoisted(() => {
  const m = () => ({ findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), createMany: vi.fn(), update: vi.fn(), upsert: vi.fn(), delete: vi.fn(), updateMany: vi.fn(), aggregate: vi.fn(), groupBy: vi.fn() });
  return { user: m(), role: m(), activity: m(), objective: m(), clubUpdate: m(), clubEvent: m(), scheduleSlot2: m(), staff: m(), staffActivity: m(), member: m(), activityGroup: m(), scheduleSlot: m(), enrollment: m(), fileObject: m(), auditLog: m(), booking: m(), payment: m(), guest: m(), facility: m(), unit: m(), inventoryItem: m(), inventoryLoan: m(), inventoryMovement: m(), classSession: m(), attendance: m(), $transaction: vi.fn() };
});
vi.mock("@/lib/db", () => ({ db }));

const { saveStaffActivity, saveStaff } = await import("@/server/staff");
const { uploadFile } = await import("@/server/files");
const { saveUser } = await import("@/server/users");
const { enroll, addSlot } = await import("@/server/schedules");
const { bulkMembers } = await import("@/server/members");
const { saveObjective, deleteObjective } = await import("@/server/objectives");
const { requestEnrollment, decideEnrollment } = await import("@/server/enrollments");
const { saveAttendance } = await import("@/server/attendance");
const { loginAction } = await import("@/server/auth-actions");
const { saveRole } = await import("@/server/users");
const { saveActivity } = await import("@/server/activities");
const bk = await import("@/server/bookings");
const inv = await import("@/server/inventory");
const att = await import("@/server/attendance");

async function loginAs(user: ReturnType<typeof makeUser>) {
  ctx.token = await tokenFor(user.id, user.sessionVersion);
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string } }) => (where.id === user.id ? user : null));
}

beforeEach(() => {
  vi.resetAllMocks();
  ctx.token = undefined;
});

describe("sesión y acceso al backoffice", () => {
  it("sin sesión → redirige a /login", async () => {
    await expect(saveStaff(null, undefined, fd({ firstName: "A", lastName: "B" }))).rejects.toThrow(/NEXT_REDIRECT/);
  });
  it("un SOCIO no puede usar acciones del backoffice", async () => {
    await loginAs(makeUser({ roleKey: "SOCIO", permissions: [] }));
    // Las acciones devuelven el error al formulario; sólo las páginas redirigen
    expect((await saveStaff(null, undefined, fd({ firstName: "A", lastName: "B" })))?.error).toMatch(/permiso/);
    expect(db.staff.create).not.toHaveBeenCalled();
  });
  it("usuario desactivado → sesión inválida", async () => {
    await loginAs(makeUser({ active: false }));
    await expect(saveStaff(null, undefined, fd({ firstName: "A", lastName: "B" }))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(db.staff.create).not.toHaveBeenCalled();
  });
  it("sesión revocada (sessionVersion distinta) → inválida", async () => {
    const u = makeUser({ sessionVersion: 3 });
    ctx.token = await tokenFor(u.id, 2);
    db.user.findUnique.mockResolvedValue(u);
    await expect(saveStaff(null, undefined, fd({ firstName: "A", lastName: "B" }))).rejects.toThrow(/NEXT_REDIRECT/);
  });
  it("rol sin el permiso → 'No tenés permiso'", async () => {
    await loginAs(makeUser({ roleKey: "PORTERIA", permissions: ["bookings.read"] }));
    const r = await saveStaffActivity("s1", undefined, fd({ activityId: "ski", role: "Profesor" }));
    expect(r?.error).toMatch(/permiso/);
  });
});

describe("alcance por área (coordinador de ski)", () => {
  const coord = makeUser({ id: "c1", roleKey: "COORDINADOR", permissions: ["staff.read", "staff.manage", "schedules.manage", "files.upload"], scopes: ["ski"] });

  it("NO puede asignar un profesor a Náutica", async () => {
    await loginAs(coord);
    db.staffActivity.count.mockResolvedValue(1); // el profesor está en ski
    const r = await saveStaffActivity("s1", undefined, fd({ activityId: "nautica", role: "Profesor" }));
    expect(r?.error).toMatch(/permiso/);
    expect(db.staffActivity.upsert).not.toHaveBeenCalled();
  });
  it("SÍ puede cargar nivel en Ski", async () => {
    await loginAs(coord);
    db.staffActivity.count.mockResolvedValue(1);
    db.activity.findUniqueOrThrow.mockResolvedValue({ id: "ski", staffLevels: ["AADIDES Nivel 1", "AADIDES Nivel 2"] });
    const r = await saveStaffActivity("s1", undefined, fd({ activityId: "ski", role: "Profesor", level: "AADIDES Nivel 2" }));
    expect(r).toEqual({ ok: "Guardado" });
    expect(db.staffActivity.upsert).toHaveBeenCalledOnce();
    expect(db.auditLog.create).toHaveBeenCalled();
  });
  it("rechaza un nivel que no existe en el área", async () => {
    await loginAs(coord);
    db.staffActivity.count.mockResolvedValue(1);
    db.activity.findUniqueOrThrow.mockResolvedValue({ id: "ski", staffLevels: ["AADIDES Nivel 1"] });
    const r = await saveStaffActivity("s1", undefined, fd({ activityId: "ski", role: "Profesor", level: "Inventado" }));
    expect(r?.error).toBe("Nivel inválido para el área");
    expect(db.staffActivity.upsert).not.toHaveBeenCalled();
  });
  it("NO puede editar un profesor que sólo está en otras áreas", async () => {
    await loginAs(coord);
    db.staffActivity.count.mockResolvedValue(0); // ninguna ficha en ski
    const r = await saveStaff("s-nautica", undefined, fd({ firstName: "A", lastName: "B" }));
    expect(r?.error).toMatch(/permiso/);
    expect(db.staff.update).not.toHaveBeenCalled();
  });
  it("NO puede subir archivos a un profesor de otra área", async () => {
    await loginAs(coord);
    db.staffActivity.count.mockResolvedValue(0);
    const r = await uploadFile("Staff", "s-nautica", undefined, fd({ file: new File(["%PDF-1.4"], "a.pdf") }));
    expect(r?.error).toMatch(/permiso/);
  });
});

describe("subida de archivos", () => {
  const admin = makeUser();
  it("rechaza HTML disfrazado de PDF", async () => {
    await loginAs(admin);
    const { putObject } = await import("@/lib/s3");
    const r = await uploadFile("Staff", "s1", undefined, fd({ file: new File(["<html><script>x</script>"], "cert.pdf", { type: "application/pdf" }) }));
    expect(r?.error).toMatch(/Formato no permitido/);
    expect(putObject).not.toHaveBeenCalled();
  });
  it("rechaza entidad desconocida (args manipulados desde el cliente)", async () => {
    await loginAs(admin);
    const r = await uploadFile("User" as never, "u1", undefined, fd({ file: new File(["%PDF-1.4"], "a.pdf") }));
    expect(r?.error).toMatch(/permiso/);
  });
  it("acepta un PDF real y lo audita", async () => {
    await loginAs(admin);
    db.fileObject.create.mockResolvedValue({ id: "f1", filename: "cert.pdf" });
    const r = await uploadFile("Staff", "s1", undefined, fd({ file: new File(["%PDF-1.4 contenido"], "cert.pdf"), category: "Certificación" }));
    expect(r).toEqual({ ok: "Archivo subido" });
    expect(db.fileObject.create.mock.calls[0][0].data.contentType).toBe("application/pdf");
  });
});

describe("usuarios", () => {
  it("un admin no puede desactivarse a sí mismo", async () => {
    const admin = makeUser({ id: "a1" });
    await loginAs(admin);
    db.role.findUniqueOrThrow.mockResolvedValue(admin.role);
    const r = await saveUser("a1", undefined, fd({ name: "Admin", email: "a1@cavla.test", roleId: admin.roleId }));
    expect(r?.error).toMatch(/desactivarte/);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  it("rol Socio exige nº de socio vinculado", async () => {
    await loginAs(makeUser({ id: "a1" }));
    db.role.findUniqueOrThrow.mockResolvedValue({ id: "r-SOCIO", key: "SOCIO" });
    const r = await saveUser(null, undefined, fd({ name: "X", email: "x@x.com", roleId: "r-SOCIO", password: "unaClaveLarga1", active: "on" }));
    expect(r?.error).toMatch(/nº de socio/);
  });
  it("cambiar el rol revoca las sesiones del usuario", async () => {
    await loginAs(makeUser({ id: "a1" }));
    db.role.findUniqueOrThrow.mockResolvedValue({ id: "r-PORTERIA", key: "PORTERIA" });
    db.user.findUniqueOrThrow.mockResolvedValue({ id: "u2", roleId: "r-ADMINISTRATIVO", role: { permissions: ["members.read"] }, activityScopes: [] });
    await saveUser("u2", undefined, fd({ name: "X", email: "x@x.com", roleId: "r-PORTERIA", active: "on" }));
    expect(db.user.update.mock.calls[0][0].data.sessionVersion).toEqual({ increment: 1 });
  });
  it("contraseña corta rechazada", async () => {
    await loginAs(makeUser({ id: "a1" }));
    const r = await saveUser(null, undefined, fd({ name: "X", email: "x@x.com", roleId: "r", password: "corta", active: "on" }));
    expect(r?.error).toMatch(/10/);
  });
});

describe("grupos y horarios", () => {
  const admin = makeUser();
  it("no inscribe si el grupo está completo", async () => {
    await loginAs(admin);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "ski", capacity: 10 });
    db.member.findUnique.mockResolvedValue({ id: "m1", status: "ACTIVO", firstName: "A", lastName: "B" });
    db.enrollment.count.mockResolvedValue(10);
    expect((await enroll("g1", undefined, fd({ number: "123" })))?.error).toBe("Grupo completo");
  });
  it("no inscribe socios morosos", async () => {
    await loginAs(admin);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "ski", capacity: null });
    db.member.findUnique.mockResolvedValue({ id: "m1", status: "MOROSO" });
    expect((await enroll("g1", undefined, fd({ number: "123" })))?.error).toMatch(/MOROSO/);
  });
  it("detecta superposición horaria del profesor", async () => {
    await loginAs(admin);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "ski" });
    db.staffActivity.findUnique.mockResolvedValue({ staff: { active: true } });
    db.scheduleSlot.findFirst.mockResolvedValue({ startTime: "09:00", endTime: "11:00", group: { name: "Ski Avanzado", activityId: "ski" } });
    const r = await addSlot("g1", undefined, fd({ dayOfWeek: "6", startTime: "10:00", endTime: "12:00", staffId: "s1" }));
    expect(r?.error).toMatch(/Ski Avanzado/);
    expect(db.scheduleSlot.create).not.toHaveBeenCalled();
  });
  it("rechaza fin antes que inicio", async () => {
    await loginAs(admin);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "ski" });
    const r = await addSlot("g1", undefined, fd({ dayOfWeek: "1", startTime: "12:00", endTime: "10:00" }));
    expect(r?.error).toMatch(/posterior/);
  });
});

describe("login", () => {
  const hash = bcrypt.hashSync("ClaveCorrecta123", 4);
  const user = { ...makeUser({ id: "u9" }), passwordHash: hash };

  it("credenciales correctas → crea sesión y resetea intentos", async () => {
    db.user.findUnique.mockResolvedValue(user);
    await expect(loginAction(undefined, fd({ email: "u9@cavla.test", password: "ClaveCorrecta123" }))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(ctx.setCookie).toHaveBeenCalledWith("cavla_session", expect.any(String), expect.objectContaining({ httpOnly: true, sameSite: "lax" }));
  });
  it("email inexistente y clave incorrecta dan el MISMO mensaje", async () => {
    db.user.findUnique.mockResolvedValueOnce(null);
    const a = await loginAction(undefined, fd({ email: "nadie@x.com", password: "x" }));
    db.user.findUnique.mockResolvedValueOnce(user);
    const b = await loginAction(undefined, fd({ email: "u9@cavla.test", password: "mala" }));
    expect(a).toEqual(b);
  });
  it("5º intento fallido bloquea la cuenta 15 min", async () => {
    db.user.findUnique.mockResolvedValue({ ...user, failedLogins: 4 });
    await loginAction(undefined, fd({ email: "u9@cavla.test", password: "mala" }));
    const data = db.user.update.mock.calls[0][0].data;
    expect(data.lockedUntil.getTime()).toBeGreaterThan(Date.now() + 14 * 60000);
  });
  it("cuenta bloqueada no entra ni con la clave correcta", async () => {
    db.user.findUnique.mockResolvedValue({ ...user, lockedUntil: new Date(Date.now() + 60000) });
    const r = await loginAction(undefined, fd({ email: "u9@cavla.test", password: "ClaveCorrecta123" }));
    expect(r?.error).toMatch(/bloqueada/);
    expect(ctx.setCookie).not.toHaveBeenCalled();
  });
  it("ignora redirecciones externas en ?next (open redirect)", async () => {
    db.user.findUnique.mockResolvedValue(user);
    const err = await loginAction(undefined, fd({ email: "u9@cavla.test", password: "ClaveCorrecta123", next: "//evil.com" })).catch((e) => e);
    expect(String(err.digest)).toContain("/admin");
    expect(String(err.digest)).not.toContain("evil");
  });
});

// ─────────── Regresiones de la auditoría IDOR / BOLA / BFLA ───────────

describe("BFLA: escalada de privilegios en usuarios y roles", () => {
  // Rol custom con users.manage pero NO admin
  const rrhh = makeUser({ id: "h1", roleKey: "RRHH", permissions: ["users.manage", "staff.read"] });
  const adminRole = { id: "r-ADMIN", key: "ADMIN", permissions: ["*"] };

  it("no puede asignarse (ni asignar) el rol Administrador", async () => {
    await loginAs(rrhh);
    db.role.findUniqueOrThrow.mockResolvedValue(adminRole);
    const r = await saveUser(null, undefined, fd({ name: "X", email: "x@x.com", roleId: "r-ADMIN", password: "unaClaveLarga1", active: "on" }));
    expect(r?.error).toMatch(/permiso/);
    expect(db.user.create).not.toHaveBeenCalled();
  });
  it("no puede editar ni resetear la contraseña de un admin (account takeover)", async () => {
    await loginAs(rrhh);
    db.role.findUniqueOrThrow.mockResolvedValue({ id: "r-X", key: "X", permissions: [] });
    db.user.findUniqueOrThrow.mockResolvedValue({ id: "a1", roleId: "r-ADMIN", role: adminRole, activityScopes: [] });
    const r = await saveUser("a1", undefined, fd({ name: "Admin", email: "a@a.com", roleId: "r-X", password: "claveDelAtacante1", active: "on" }));
    expect(r?.error).toMatch(/permiso/);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  it("no puede crear un rol con permisos que no tiene", async () => {
    await loginAs(rrhh);
    const r = await saveRole(null, undefined, fd({ key: "SUPER", name: "Super", permissions: "payments.manage" }));
    expect(r?.error).toMatch(/permiso/);
    expect(db.role.create).not.toHaveBeenCalled();
  });
  it("no puede editar un rol más privilegiado que el suyo", async () => {
    await loginAs(rrhh);
    db.role.findUniqueOrThrow.mockResolvedValue({ id: "r-ADM", key: "ADMINISTRATIVO", permissions: ["members.manage", "payments.manage"] });
    const r = await saveRole("r-ADM", undefined, fd({ name: "Adm", permissions: "staff.read" }));
    expect(r?.error).toMatch(/permiso/);
    expect(db.role.update).not.toHaveBeenCalled();
  });
  it("sí puede crear un rol con un subconjunto de sus permisos", async () => {
    await loginAs(rrhh);
    db.role.create.mockResolvedValue({ id: "r-new" });
    expect(await saveRole(null, undefined, fd({ key: "LECTOR", name: "Lector", permissions: "staff.read" }))).toEqual({ ok: "Rol guardado" });
  });
  it("un usuario con alcance no puede crear usuarios sin alcance (que verían todo)", async () => {
    await loginAs(makeUser({ id: "h2", roleKey: "RRHH", permissions: ["users.manage", "staff.read"], scopes: ["ski"] }));
    db.role.findUniqueOrThrow.mockResolvedValue({ id: "r-L", key: "LECTOR", permissions: ["staff.read"] });
    const r = await saveUser(null, undefined, fd({ name: "X", email: "x@x.com", roleId: "r-L", password: "unaClaveLarga1", active: "on" }));
    expect(r?.error).toMatch(/permiso/);
  });
});

describe("BOLA: profesores huérfanos y altas de coordinador", () => {
  const coord = makeUser({ id: "c1", roleKey: "COORDINADOR", permissions: ["staff.read", "staff.manage", "files.upload"], scopes: ["ski"] });

  it("un coordinador no accede a un profesor sin áreas", async () => {
    await loginAs(coord);
    db.staffActivity.count.mockResolvedValue(0);
    expect((await saveStaff("huerfano", undefined, fd({ firstName: "A", lastName: "B" })))?.error).toMatch(/permiso/);
    expect((await uploadFile("Staff", "huerfano", undefined, fd({ file: new File(["%PDF-1.4"], "a.pdf") })))?.error).toMatch(/permiso/);
  });
  it("un coordinador debe elegir un área al dar de alta", async () => {
    await loginAs(coord);
    expect((await saveStaff(null, undefined, fd({ firstName: "A", lastName: "B" })))?.error).toMatch(/Elegí el área/);
    expect(db.staff.create).not.toHaveBeenCalled();
  });
  it("…y no puede ser un área ajena", async () => {
    await loginAs(coord);
    expect((await saveStaff(null, undefined, fd({ firstName: "A", lastName: "B", activityId: "nautica" })))?.error).toMatch(/permiso/);
    expect(db.staff.create).not.toHaveBeenCalled();
  });
  it("alta en su área: crea profesor + ficha en una sola operación", async () => {
    await loginAs(coord);
    db.staff.create.mockResolvedValue({ id: "s-new" });
    await expect(saveStaff(null, undefined, fd({ firstName: "A", lastName: "B", activityId: "ski" }))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(db.staff.create.mock.calls[0][0].data.activities).toEqual({ create: { activityId: "ski" } });
  });
});

describe("Datos sensibles de socios (DNI, apto médico)", () => {
  it("un coordinador (members.read) NO accede a la documentación de socios", async () => {
    await loginAs(makeUser({ roleKey: "COORDINADOR", permissions: ["members.read", "files.upload"] }));
    expect((await uploadFile("Member", "m1", undefined, fd({ file: new File(["%PDF-1.4"], "apto.pdf") })))?.error).toMatch(/permiso/);
  });
  it("Secretaría (members.files) sí", async () => {
    await loginAs(makeUser({ roleKey: "ADMINISTRATIVO", permissions: ["members.read", "members.files", "files.upload"] }));
    db.fileObject.create.mockResolvedValue({ id: "f1", filename: "apto.pdf" });
    expect(await uploadFile("Member", "m1", undefined, fd({ file: new File(["%PDF-1.4"], "apto.pdf") }))).toEqual({ ok: "Archivo subido" });
  });
});

describe("BOLA: horarios", () => {
  const coord = makeUser({ id: "c1", roleKey: "COORDINADOR", permissions: ["schedules.manage"], scopes: ["ski"] });
  it("no se puede asignar un profesor que no es del área del grupo", async () => {
    await loginAs(coord);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "ski" });
    db.staffActivity.findUnique.mockResolvedValue(null);
    const r = await addSlot("g1", undefined, fd({ dayOfWeek: "1", startTime: "10:00", endTime: "11:00", staffId: "s-nautica" }));
    expect(r?.error).toMatch(/no pertenece/);
    expect(db.scheduleSlot.create).not.toHaveBeenCalled();
  });
  it("la superposición con otra área no revela el nombre del grupo ajeno", async () => {
    await loginAs(coord);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "ski" });
    db.staffActivity.findUnique.mockResolvedValue({ staff: { active: true } });
    db.scheduleSlot.findFirst.mockResolvedValue({ startTime: "09:00", endTime: "11:00", group: { name: "Náutica Secreta", activityId: "nautica" } });
    const r = await addSlot("g1", undefined, fd({ dayOfWeek: "1", startTime: "10:00", endTime: "12:00", staffId: "s1" }));
    expect(r?.error).toMatch(/otra clase/);
    expect(r?.error).not.toMatch(/Náutica Secreta/);
  });
});

describe("BFLA: áreas", () => {
  const scoped = makeUser({ roleKey: "JEFE_SKI", permissions: ["activities.manage"], scopes: ["ski"] });
  it("con alcance no puede editar un área ajena", async () => {
    await loginAs(scoped);
    expect((await saveActivity("nautica", undefined, fd({ name: "X", color: "#000000" })))?.error).toMatch(/permiso/);
    expect(db.activity.update).not.toHaveBeenCalled();
  });
  it("con alcance no puede crear áreas nuevas", async () => {
    await loginAs(scoped);
    expect((await saveActivity(null, undefined, fd({ name: "X", color: "#000000", slug: "x" })))?.error).toMatch(/permiso/);
  });
});

// ─────────── Reservas, inventario y asistencia ───────────

describe("Reservas: acceso del titular y del staff", () => {
  it("con un token incorrecto no se puede subir comprobante ni cancelar (IDOR por código)", async () => {
    db.booking.findUnique.mockResolvedValue({ id: "b1", code: "DOR-AAAA", accessTokenHash: "a".repeat(64), memberId: null, status: "PENDING_PAYMENT", facility: { settings: null } });
    expect((await bk.customerCancel("DOR-AAAA", "token-adivinado", undefined))?.error).toMatch(/permiso/);
    expect((await bk.customerUpload("DOR-AAAA", null, "pago", undefined, fd({ file: new File(["%PDF-1.4"], "c.pdf") })))?.error).toMatch(/permiso/);
    expect(db.booking.update).not.toHaveBeenCalled();
  });
  it("un socio no puede operar la reserva de otro socio", async () => {
    await loginAs(makeUser({ roleKey: "SOCIO", permissions: [], memberId: "m-yo" }));
    db.booking.findUnique.mockResolvedValue({ id: "b2", code: "DOR-BBBB", accessTokenHash: null, memberId: "m-otro", status: "CONFIRMED", facility: { settings: null } });
    expect((await bk.customerCancel("DOR-BBBB", null, undefined))?.error).toMatch(/permiso/);
  });
  it("Reservas (alcance refugio) no puede aprobar pagos de otra área", async () => {
    await loginAs(makeUser({ roleKey: "RESERVAS", permissions: ["bookings.read", "bookings.manage", "payments.manage"], scopes: ["refugio"] }));
    db.payment.findUniqueOrThrow.mockResolvedValue({ id: "p1", bookingId: "b9", amount: 1000 });
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: "b9", facility: { activityId: "nautica" } });
    expect((await bk.approvePayment("p1", undefined))?.error).toMatch(/permiso/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("un PROFESOR no puede tocar reservas", async () => {
    await loginAs(makeUser({ roleKey: "PROFESOR", permissions: ["schedules.read", "attendance.take", "inventory.read"] }));
    expect((await bk.releaseCode("b1", undefined))?.error).toMatch(/permiso/);
  });
  it("no se libera el código sin trekking validado", async () => {
    await loginAs(makeUser());
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: "b1", status: "CONFIRMED", trekkingOk: false, facility: { activityId: "refugio", accessCode: "1234" } });
    expect((await bk.releaseCode("b1", undefined))?.error).toMatch(/trekking/);
    expect(db.booking.update).not.toHaveBeenCalled();
  });
  it("no se libera el código si la reserva no está paga", async () => {
    await loginAs(makeUser());
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: "b1", status: "PENDING_PAYMENT", trekkingOk: true, facility: { activityId: "refugio", accessCode: "1234" } });
    expect((await bk.releaseCode("b1", undefined))?.error).toMatch(/confirmada/);
  });
  it("transición de estado inválida (finalizada → check-in) rechazada", async () => {
    await loginAs(makeUser());
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: "b1", status: "COMPLETED", facility: { activityId: "refugio" } });
    expect((await bk.changeStatus("b1", "CHECKED_IN", undefined, fd({})))?.error).toMatch(/No se puede/);
  });
  it("un socio no puede asignar una parcela a nombre de otro socio", async () => {
    await loginAs(makeUser({ roleKey: "SOCIO", permissions: [], memberId: "m-yo" }));
    db.unit.findUniqueOrThrow.mockResolvedValue({ id: "u1", facility: { activityId: "barlovento" } });
    const r = await bk.assignParcel(undefined, fd({ unitId: "u1", date: "2026-12-20", people: "4", memberNumber: "1005" }));
    expect(r?.error).toMatch(/permiso/);
  });
});

describe("Inventario", () => {
  const coord = makeUser({ roleKey: "COORDINADOR", permissions: ["inventory.read", "inventory.manage"], scopes: ["esqui"] });
  it("un coordinador de ski no mueve stock de náutica", async () => {
    await loginAs(coord);
    db.inventoryItem.findUniqueOrThrow.mockResolvedValue({ id: "i1", activityId: "nautica" });
    expect((await inv.moveStock("i1", undefined, fd({ type: "ALTA", quantity: "2" })))?.error).toMatch(/permiso/);
  });
  it("PROFESOR (sólo lectura) no puede prestar equipo", async () => {
    await loginAs(makeUser({ roleKey: "PROFESOR", permissions: ["inventory.read"] }));
    expect((await inv.lendItem("i1", undefined, fd({ quantity: "1", borrowerName: "X" })))?.error).toMatch(/permiso/);
  });
  it("una baja exige motivo", async () => {
    await loginAs(coord);
    db.inventoryItem.findUniqueOrThrow.mockResolvedValue({ id: "i1", activityId: "esqui" });
    expect((await inv.moveStock("i1", undefined, fd({ type: "BAJA", quantity: "1" })))?.error).toMatch(/motivo/);
  });
  it("no se presta un ítem que no es prestable", async () => {
    await loginAs(coord);
    db.inventoryItem.findUniqueOrThrow.mockResolvedValue({ id: "i1", activityId: "esqui", loanable: false });
    expect((await inv.lendItem("i1", undefined, fd({ quantity: "1", borrowerName: "X" })))?.error).toMatch(/no se presta/);
  });
});

describe("Asistencia", () => {
  const prof = makeUser({ roleKey: "PROFESOR", permissions: ["schedules.read", "attendance.take"], scopes: ["esqui"] });
  it("un profesor de ski no toma asistencia en náutica", async () => {
    await loginAs(prof);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "nautica", activity: { tracksAttendance: true }, enrollments: [] });
    expect((await att.saveAttendance("g1", undefined, fd({ date: "2026-11-20" })))?.error).toMatch(/permiso/);
  });
  it("no se toma asistencia a futuro", async () => {
    await loginAs(prof);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "esqui", activity: { tracksAttendance: true }, enrollments: [] });
    expect((await att.saveAttendance("g1", undefined, fd({ date: "2099-01-01" })))?.error).toMatch(/futuro/);
  });
  it("sólo registra a los inscriptos (ignora memberIds inyectados)", async () => {
    await loginAs(prof);
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "esqui", activity: { tracksAttendance: true }, enrollments: [{ memberId: "m1" }] });
    const tx = { classSession: { upsert: vi.fn().mockResolvedValue({ id: "s1" }) }, attendance: { upsert: vi.fn() } };
    db.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));
    await att.saveAttendance("g1", undefined, fd({ date: "2026-11-20", st_m1: "PRESENTE", st_intruso: "PRESENTE" }));
    expect(tx.attendance.upsert).toHaveBeenCalledTimes(1);
    expect(tx.attendance.upsert.mock.calls[0][0].create.memberId).toBe("m1");
  });
  it("no se toma asistencia en áreas que no la llevan (refugio)", async () => {
    await loginAs(makeUser());
    db.activityGroup.findUniqueOrThrow.mockResolvedValue({ id: "g1", activityId: "refugio", activity: { tracksAttendance: false }, enrollments: [] });
    expect((await att.saveAttendance("g1", undefined, fd({ date: "2026-11-20" })))?.error).toMatch(/no lleva/);
  });
});

describe("Rampa", () => {
  it("un coordinador de ski no confirma turnos de la rampa (Náutica)", async () => {
    await loginAs(makeUser({ roleKey: "COORDINADOR", permissions: ["bookings.manage"], scopes: ["esqui"] }));
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: "r1", status: "REQUESTED", facility: { kind: "RAMP", activityId: "nautica", settings: null } });
    expect((await bk.confirmRampSlot("r1", undefined, fd({ startTime: "10:00" })))?.error).toMatch(/permiso/);
  });
  it("no se confirma un turno fuera de la grilla", async () => {
    await loginAs(makeUser());
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: "r1", status: "REQUESTED", checkIn: new Date("2030-01-10T00:00:00Z"), facility: { kind: "RAMP", activityId: "nautica", settings: null } });
    expect((await bk.confirmRampSlot("r1", undefined, fd({ startTime: "10:10" })))?.error).toMatch(/fuera del horario/);
  });
  it("el titular no puede pagar antes de que el club confirme el turno", async () => {
    db.booking.findUnique.mockResolvedValue({ id: "r1", code: "RAM-X", accessTokenHash: null, memberId: "m1", status: "REQUESTED", facility: {} });
    await loginAs(makeUser({ roleKey: "SOCIO", permissions: [], memberId: "m1" }));
    expect((await bk.customerUpload("RAM-X", null, "pago", undefined, fd({ file: new File(["%PDF-1.4"], "c.pdf") })))?.error).toMatch(/confirme el horario/);
  });
  it("excedente sólo sobre maniobras confirmadas y con permiso de pagos", async () => {
    await loginAs(makeUser({ roleKey: "RESERVAS", permissions: ["bookings.manage"] }));
    expect((await bk.addRampExtra("r1", undefined, fd({ blocks: "1" })))?.error).toMatch(/permiso/);
  });
});

describe("alta masiva de socios", () => {
  const admin = makeUser();
  const planilla = "Pérez\tJuana\t52176985\t14/03/2016\nSinNombre\t\t51840222\nGómez\tTomás\t12";

  beforeEach(() => {
    db.member.aggregate.mockResolvedValue({ _max: { number: 1000 } });
    db.member.findMany.mockResolvedValue([]);
    db.member.createMany.mockResolvedValue({ count: 1 });
    db.enrollment.findMany.mockResolvedValue([]);
    db.enrollment.createMany.mockResolvedValue({ count: 1 });
  });

  it("sin permiso de socios no carga nada", async () => {
    await loginAs(makeUser({ roleKey: "PROFESOR", permissions: ["schedules.read"] }));
    const r = await bulkMembers(undefined, fd({ rows: planilla, category: "No socio" }));
    expect(r?.error).toMatch(/permiso/);
    expect(db.member.createMany).not.toHaveBeenCalled();
  });

  it("la vista previa no escribe: sólo dice qué haría", async () => {
    await loginAs(admin);
    const r = await bulkMembers(undefined, fd({ rows: planilla, category: "No socio" }));
    expect(db.member.createMany).not.toHaveBeenCalled();
    expect(r?.rows?.map((x) => x.state)).toEqual(["nueva", "error", "error"]);
    expect(r?.rows?.[0].number).toBe(1001);
    expect(r?.done).toBeFalsy();
  });

  it("al confirmar crea sólo las filas válidas, numerándolas desde la última", async () => {
    await loginAs(admin);
    const r = await bulkMembers(undefined, fd({ rows: planilla, category: "No socio", confirm: "on" }));
    expect(r?.error).toBeUndefined();
    expect(db.member.createMany).toHaveBeenCalledTimes(1);
    const data = db.member.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ number: 1001, firstName: "Juana", lastName: "Pérez", dni: "52176985", category: "No socio", status: "ACTIVO" });
    expect(r?.done).toBe(true);
  });

  it("a quien ya tiene ficha no se le toca nada", async () => {
    await loginAs(admin);
    db.member.findMany.mockResolvedValue([{ id: "m1", dni: "52176985", number: 7, firstName: "Juana", lastName: "Pérez" }]);
    const r = await bulkMembers(undefined, fd({ rows: "Pérez\tJuana\t52176985", category: "Activo" }));
    expect(r?.rows?.[0]).toMatchObject({ state: "existente", number: 7 });
    expect(db.member.createMany).not.toHaveBeenCalled();
    // y si ya están todos y no hay grupo, no hay nada que hacer
    expect((await bulkMembers(undefined, fd({ rows: "Pérez\tJuana\t52176985", category: "Activo", confirm: "on" })))?.error).toMatch(/nada para cargar/);
  });

  it("no pasa del cupo del grupo", async () => {
    await loginAs(admin);
    db.activityGroup.findUnique.mockResolvedValue({ id: "g1", activityId: "colonia", name: "Colonia", capacity: 5, _count: { enrollments: 5 } });
    const r = await bulkMembers(undefined, fd({ rows: "Pérez\tJuana\t52176985", category: "No socio", groupId: "g1", confirm: "on" }));
    expect(r?.error).toMatch(/No entran/);
    expect(db.member.createMany).not.toHaveBeenCalled();
  });

  it("inscribe en el grupo a los que se crean", async () => {
    await loginAs(admin);
    db.activityGroup.findUnique.mockResolvedValue({ id: "g1", activityId: "colonia", name: "Colonia", capacity: null, _count: { enrollments: 0 } });
    db.member.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "m9" }]);
    const r = await bulkMembers(undefined, fd({ rows: "Pérez\tJuana\t52176985", category: "No socio", groupId: "g1", confirm: "on" }));
    expect(r?.error).toBeUndefined();
    expect(db.enrollment.createMany).toHaveBeenCalledWith({ data: [{ groupId: "g1", memberId: "m9" }], skipDuplicates: true });
  });
});

describe("plan del club: objetivos alineados", () => {
  const admin = makeUser();
  const base = { code: "ESQ-9", title: "Objetivo de prueba", status: "EN_CURSO", active: "on" };

  it("un objetivo de área no puede quedar suelto", async () => {
    await loginAs(admin);
    const r = await saveObjective(null, undefined, fd({ ...base, activityId: "ski" }));
    expect(r?.error).toMatch(/se alinea/i);
    expect(db.objective.create).not.toHaveBeenCalled();
  });

  it("sólo se alinea a un objetivo general del club", async () => {
    await loginAs(admin);
    db.objective.findUnique.mockResolvedValue({ id: "o2", activityId: "nautica" }); // el padre es de un área
    const r = await saveObjective(null, undefined, fd({ ...base, activityId: "ski", parentId: "o2" }));
    expect(r?.error).toMatch(/general del club/i);
    expect(db.objective.create).not.toHaveBeenCalled();
  });

  it("un objetivo del club no cuelga de otro", async () => {
    await loginAs(admin);
    const r = await saveObjective(null, undefined, fd({ ...base, code: "C9", parentId: "o1" }));
    expect(r?.error).toMatch(/no cuelga/i);
  });

  it("crea el objetivo de área bien alineado", async () => {
    await loginAs(admin);
    db.objective.findUnique.mockImplementation(async ({ where }: { where: { id?: string; code?: string } }) =>
      where.id === "o1" ? { id: "o1", activityId: null } : null);
    db.objective.create.mockResolvedValue({ id: "nuevo" });
    const r = await saveObjective(null, undefined, fd({ ...base, activityId: "ski", parentId: "o1" }));
    expect(r?.error).toBeUndefined();
    expect(db.objective.create.mock.calls[0][0].data).toMatchObject({ code: "ESQ-9", activityId: "ski", parentId: "o1" });
  });

  it("no borra un objetivo con historia: se cancela", async () => {
    await loginAs(admin);
    db.objective.findUniqueOrThrow.mockResolvedValue({ id: "o1", code: "C1", activityId: null, _count: { children: 0, updates: 3, events: 1 } });
    const r = await deleteObjective("o1", undefined);
    expect(r?.error).toMatch(/Cancelado/);
    expect(db.objective.delete).not.toHaveBeenCalled();
  });

  it("sin club.manage no se tocan los objetivos", async () => {
    await loginAs(makeUser({ roleKey: "COORDINADOR", permissions: ["schedules.read"] }));
    expect((await saveObjective(null, undefined, fd({ ...base, code: "C9" })))?.error).toMatch(/permiso/);
  });
});

describe("inscripción desde el portal del socio", () => {
  const socio = makeUser({ id: "u9", roleKey: "SOCIO", permissions: [], memberId: "m1" });
  const grupo = { id: "g1", name: "Ski Infantil", activityId: "ski", active: true, selfEnroll: true, capacity: 10, activity: { name: "Escuela de Ski" } };

  beforeEach(() => {
    // Grupo familiar: el socio m1 y su hijo m2
    db.member.findUniqueOrThrow.mockImplementation(async ({ where }: { where: { id: string } }) =>
      where.id === "m1" ? { id: "m1", holderId: null, number: 10, firstName: "José", lastName: "P" } : { id: "m2", holderId: "m1", firstName: "Juan", lastName: "P", emergencyContact: null, healthNotes: null });
    db.member.findMany.mockResolvedValue([{ id: "m1" }, { id: "m2" }]);
    db.enrollment.findUnique.mockResolvedValue(null);
    db.enrollment.findFirst.mockResolvedValue(null);
    db.enrollment.count.mockResolvedValue(0);
    db.member.aggregate.mockResolvedValue({ _max: { number: 1000 } });
  });

  it("no deja anotarse en un grupo que no abrió inscripción", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue({ ...grupo, selfEnroll: false });
    const r = await requestEnrollment("g1", undefined, fd({ memberId: "m2" }));
    expect(r?.error).toMatch(/no toma inscripciones/i);
    expect(db.enrollment.create).not.toHaveBeenCalled();
  });

  it("no deja anotar a alguien que no es del grupo familiar", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue(grupo);
    const r = await requestEnrollment("g1", undefined, fd({ memberId: "ajeno" }));
    expect(r?.error).toMatch(/grupo familiar/i);
    expect(db.enrollment.create).not.toHaveBeenCalled();
  });

  it("respeta el cupo contando los pedidos pendientes", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue(grupo);
    db.member.findUniqueOrThrow.mockResolvedValue({ id: "m2", firstName: "Juan", lastName: "P", birthDate: new Date("2016-03-14"), status: "ACTIVO", emergencyContact: "x", healthNotes: null });
    db.enrollment.count.mockResolvedValue(10);
    const r = await requestEnrollment("g1", undefined, fd({ memberId: "m2" }));
    expect(r?.error).toMatch(/completo/i);
  });

  it("el pedido del socio queda PENDIENTE, no inscripto", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue({ ...grupo, ageMin: 4, ageMax: 10 });
    db.member.findUniqueOrThrow.mockResolvedValue({ id: "m2", firstName: "Juan", lastName: "P", birthDate: new Date("2018-03-14"), status: "ACTIVO", emergencyContact: null, healthNotes: null });
    const r = await requestEnrollment("g1", undefined, fd({ memberId: "m2", note: "va con el hermano", emergencyContact: "José 2944-551234" }));
    expect(r?.error).toBeUndefined();
    expect(db.enrollment.upsert.mock.calls[0][0].create).toMatchObject({ groupId: "g1", memberId: "m2", status: "PENDIENTE", requestedById: "u9" });
    // y completa el contacto de emergencia en la ficha
    expect(db.member.update.mock.calls[0][0].data).toMatchObject({ emergencyContact: "José 2944-551234" });
  });

  it("no anota a un adulto en un grupo de 4 a 10 años", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue({ ...grupo, ageMin: 4, ageMax: 10 });
    db.member.findUniqueOrThrow.mockResolvedValue({ id: "m1", firstName: "José", lastName: "P", birthDate: new Date("1980-05-05"), status: "ACTIVO", emergencyContact: "mamá 2944", healthNotes: null });
    const r = await requestEnrollment("g1", undefined, fd({ memberId: "m1", emergencyContact: "x" }));
    expect(r?.error).toMatch(/de 4 a 10 años/);
    expect(db.enrollment.upsert).not.toHaveBeenCalled();
  });

  it("si el grupo tiene edades y no hay fecha de nacimiento, no lo deja pasar", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue({ ...grupo, ageMin: 4, ageMax: 10 });
    db.member.findUniqueOrThrow.mockResolvedValue({ id: "m2", firstName: "Juan", lastName: "P", birthDate: null, status: "ACTIVO", emergencyContact: "x", healthNotes: null });
    expect((await requestEnrollment("g1", undefined, fd({ memberId: "m2" })))?.error).toMatch(/fecha de nacimiento/i);
  });

  it("exige contacto de emergencia", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue(grupo);
    db.member.findUniqueOrThrow.mockResolvedValue({ id: "m2", firstName: "Juan", lastName: "P", birthDate: new Date("2016-03-14"), status: "ACTIVO", emergencyContact: null, healthNotes: null });
    expect((await requestEnrollment("g1", undefined, fd({ memberId: "m2" })))?.error).toMatch(/emergencia/i);
  });

  it("no anota a un socio dado de baja o moroso", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue(grupo);
    db.member.findUniqueOrThrow.mockResolvedValue({ id: "m2", firstName: "Juan", lastName: "P", birthDate: new Date("2016-03-14"), status: "MOROSO", emergencyContact: "x", healthNotes: null });
    expect((await requestEnrollment("g1", undefined, fd({ memberId: "m2", emergencyContact: "x" })))?.error).toMatch(/MOROSO/);
  });

  it("si la validación falla, no crea la ficha de la persona nueva", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue({ ...grupo, ageMin: 4, ageMax: 10 });
    db.member.findUnique.mockResolvedValue(null); // el DNI no existe
    const r = await requestEnrollment("g1", undefined, fd({ memberId: "", firstName: "Ana", lastName: "P", dni: "52176985", birthDate: "1979-01-01", emergencyContact: "x" }));
    expect(r?.error).toMatch(/de 4 a 10 años/);
    expect(db.member.create).not.toHaveBeenCalled();
  });

  it("no lo anota a dos grupos de la misma actividad", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue(grupo);
    db.member.findUniqueOrThrow.mockResolvedValue({ id: "m2", firstName: "Juan", lastName: "P", birthDate: new Date("2016-03-14"), status: "ACTIVO", emergencyContact: "x", healthNotes: null });
    db.enrollment.findFirst.mockResolvedValue({ id: "e0", group: { name: "Ski Competencia" } });
    const r = await requestEnrollment("g1", undefined, fd({ memberId: "m2", emergencyContact: "x" }));
    expect(r?.error).toMatch(/ya está en Ski Competencia/);
    expect(db.enrollment.upsert).not.toHaveBeenCalled();
  });

  it("completa la fecha de nacimiento que falta en la ficha", async () => {
    await loginAs(socio);
    db.activityGroup.findUnique.mockResolvedValue({ ...grupo, ageMin: 4, ageMax: 10 });
    db.member.findUniqueOrThrow.mockResolvedValue({ id: "m2", firstName: "Juan", lastName: "P", birthDate: null, status: "ACTIVO", emergencyContact: "x", healthNotes: null });
    const r = await requestEnrollment("g1", undefined, fd({ memberId: "m2", birthDate: "2018-03-14", emergencyContact: "x" }));
    expect(r?.error).toBeUndefined();
    expect(db.member.update.mock.calls[0][0].data.birthDate).toBeInstanceOf(Date);
  });

  it("un socio no puede confirmar su propia inscripción", async () => {
    await loginAs(socio);
    const r = await decideEnrollment("e1", true, undefined);
    expect(r?.error).toMatch(/permiso/);
    expect(db.enrollment.update).not.toHaveBeenCalled();
  });

  it("secretaría confirma y pasa a la lista del grupo", async () => {
    await loginAs(makeUser());
    db.enrollment.findUniqueOrThrow.mockResolvedValue({ id: "e1", groupId: "g1", memberId: "m2", status: "PENDIENTE", note: null, group: { id: "g1", name: "Ski", activityId: "ski", capacity: 10 }, member: { firstName: "Juan", lastName: "P" } });
    const r = await decideEnrollment("e1", true, undefined);
    expect(r?.error).toBeUndefined();
    expect(db.enrollment.update.mock.calls[0][0].data).toMatchObject({ status: "CONFIRMADA" });
  });
});

describe("asistencia: la toma el profesor de sus grupos", () => {
  const profeOver = { id: "u7", roleKey: "PROFESOR", permissions: ["schedules.read", "attendance.take"] };
  const grupo = (slots: { staffId: string | null }[]) => ({
    id: "g1", activityId: "ski", activity: { tracksAttendance: true },
    enrollments: [{ memberId: "m2" }], slots,
  });

  it("un profesor no toma asistencia de un grupo que no es suyo", async () => {
    await loginAs(makeUser({ ...profeOver, staffId: "s1" }));
    db.activityGroup.findUniqueOrThrow.mockResolvedValue(grupo([{ staffId: "s9" }]));
    const r = await saveAttendance("g1", undefined, fd({ date: "2026-11-27", st_m2: "PRESENTE" }));
    expect(r?.error).toMatch(/grupos que tenés asignados/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("sí toma asistencia del grupo que le asignaron", async () => {
    await loginAs(makeUser({ ...profeOver, staffId: "s1" }));
    db.activityGroup.findUniqueOrThrow.mockResolvedValue(grupo([{ staffId: "s1" }]));
    const r = await saveAttendance("g1", undefined, fd({ date: "2026-11-27", st_m2: "PRESENTE" }));
    expect(r?.error).toBeUndefined();
    expect(db.$transaction).toHaveBeenCalled();
  });

  it("secretaría y coordinación siguen pudiendo, aunque no sean el profesor del grupo", async () => {
    await loginAs(makeUser());
    db.activityGroup.findUniqueOrThrow.mockResolvedValue(grupo([{ staffId: "s9" }]));
    const r = await saveAttendance("g1", undefined, fd({ date: "2026-11-27", st_m2: "AUSENTE" }));
    expect(r?.error).toBeUndefined();
  });
});
