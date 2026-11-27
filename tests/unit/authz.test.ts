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
  const m = () => ({ findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), upsert: vi.fn(), delete: vi.fn(), updateMany: vi.fn() });
  return { user: m(), role: m(), activity: m(), staff: m(), staffActivity: m(), member: m(), activityGroup: m(), scheduleSlot: m(), enrollment: m(), fileObject: m(), auditLog: m() };
});
vi.mock("@/lib/db", () => ({ db }));

const { saveStaffActivity, saveStaff } = await import("@/server/staff");
const { uploadFile } = await import("@/server/files");
const { saveUser } = await import("@/server/users");
const { enroll, addSlot } = await import("@/server/schedules");
const { loginAction } = await import("@/server/auth-actions");
const { saveRole } = await import("@/server/users");
const { saveActivity } = await import("@/server/activities");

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
  it("un SOCIO no puede usar acciones del backoffice (va al portal)", async () => {
    await loginAs(makeUser({ roleKey: "SOCIO", permissions: [] }));
    await expect(saveStaff(null, undefined, fd({ firstName: "A", lastName: "B" }))).rejects.toThrow(/NEXT_REDIRECT/);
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
