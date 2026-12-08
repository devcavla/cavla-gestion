"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { optStr, reqStr, checkbox } from "@/lib/form";
import { PERMISSIONS, canGrant, canGrantScopes } from "@/lib/permissions";

const userSchema = z.object({
  name: reqStr(),
  email: z.string().trim().toLowerCase().email(),
  roleId: reqStr(),
  memberNumber: optStr,
  staffId: optStr,
  active: checkbox,
  password: z.preprocess((v) => (v == null || v === "" ? undefined : v), z.string().min(10, "Contraseña: mínimo 10 caracteres").max(200).optional()),
});

export async function saveUser(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("users.manage", { action: true });
    const d = userSchema.parse({
      name: fd.get("name"), email: fd.get("email"), roleId: fd.get("roleId"), memberNumber: fd.get("memberNumber"), staffId: fd.get("staffId"), active: fd.get("active"), password: fd.get("password"),
    });
    const scopes = fd.getAll("scopes").map(String);
    const role = await db.role.findUniqueOrThrow({ where: { id: d.roleId } });
    // Anti-escalada: no asignar un rol con más permisos que los propios ni áreas fuera del propio alcance
    if (!canGrant(u.permissions, role.permissions)) throw new Error("No autorizado");
    if (!canGrantScopes(scopedActivityIds(u), scopes)) throw new Error("No autorizado");
    let memberId: string | null = null;
    if (d.memberNumber) {
      const m = await db.member.findUnique({ where: { number: Number(d.memberNumber) } });
      if (!m) throw new UserError(`No existe el socio nº ${d.memberNumber}`);
      memberId = m.id;
    }
    if (role.key === "SOCIO" && !memberId) throw new UserError("Un usuario con rol Socio debe vincularse a un nº de socio");

    // Ficha de profesor: con esto ve "Mis clases" y toma asistencia de sus grupos
    let staffId: string | null = null;
    if (d.staffId) {
      const st = await db.staff.findUnique({ where: { id: d.staffId } });
      if (!st) throw new UserError("El profesor elegido no existe");
      const ocupado = await db.user.findUnique({ where: { staffId: st.id } });
      if (ocupado && ocupado.id !== id) throw new UserError(`${st.firstName} ${st.lastName} ya está vinculado a otro usuario`);
      staffId = st.id;
    }
    if (id === u.id && (!d.active || role.key !== u.role.key)) throw new UserError("No podés desactivarte ni cambiarte el rol a vos mismo");

    const base = { name: d.name, email: d.email, roleId: d.roleId, memberId, staffId, active: d.active, activityScopes: { set: scopes.map((id) => ({ id })) } };
    if (id) {
      const prev = await db.user.findUniqueOrThrow({ where: { id }, include: { role: true, activityScopes: { select: { id: true } } } });
      // No se puede editar (ni resetear la clave de) un usuario con más privilegios o fuera del propio alcance
      if (!canGrant(u.permissions, prev.role.permissions)) throw new Error("No autorizado");
      const actorScopes = scopedActivityIds(u);
      if (actorScopes && !canGrantScopes(actorScopes, prev.activityScopes.map((a) => a.id))) throw new Error("No autorizado");
      const revoke = !d.active || prev.roleId !== d.roleId || !!d.password;
      await db.user.update({
        where: { id },
        data: { ...base, ...(d.password ? { passwordHash: await bcrypt.hash(d.password, 12) } : {}), ...(revoke ? { sessionVersion: { increment: 1 } } : {}) },
      });
      await audit(u.id, "user.update", "User", id, { roleKey: role.key, active: d.active, scopes, passwordReset: !!d.password });
    } else {
      if (!d.password) throw new UserError("Definí una contraseña inicial");
      const n = await db.user.create({ data: { ...base, activityScopes: { connect: scopes.map((id) => ({ id })) }, passwordHash: await bcrypt.hash(d.password, 12) } });
      await audit(u.id, "user.create", "User", n.id, { roleKey: role.key, scopes });
    }
    revalidatePath("/admin/usuarios");
    return "Usuario guardado";
  });
}

export async function saveRole(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("users.manage", { action: true });
    const name = reqStr().parse(fd.get("name"));
    const description = optStr.parse(fd.get("description")) ?? null;
    const perms = fd.getAll("permissions").map(String).filter((p) => p in PERMISSIONS);
    if (!canGrant(u.permissions, perms)) throw new Error("No autorizado");
    if (id) {
      const r = await db.role.findUniqueOrThrow({ where: { id } });
      if (r.key === "ADMIN") throw new UserError("El rol Administrador no se modifica");
      if (!canGrant(u.permissions, r.permissions)) throw new Error("No autorizado");
      await db.role.update({ where: { id }, data: { name, description, permissions: perms } });
      // Cambió el alcance del rol: forzar re-login de sus usuarios
      await db.user.updateMany({ where: { roleId: id }, data: { sessionVersion: { increment: 1 } } });
      await audit(u.id, "role.update", "Role", id, { permissions: perms });
    } else {
      const key = z.string().trim().toUpperCase().regex(/^[A-Z_]{3,30}$/, "Clave: letras y _").parse(fd.get("key"));
      const r = await db.role.create({ data: { key, name, description, permissions: perms } });
      await audit(u.id, "role.create", "Role", r.id, { permissions: perms });
    }
    revalidatePath("/admin/usuarios");
    return "Rol guardado";
  });
}
