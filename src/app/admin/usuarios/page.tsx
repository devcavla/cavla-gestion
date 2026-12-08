import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, hasPerm } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveUser, saveRole } from "@/server/users";
import { PERMISSIONS } from "@/lib/permissions";
import type { Activity, Role, Staff } from "@prisma/client";

export default async function UsersPage() {
  const u = await requirePermission("users.manage");
  const [users, roles, activities, staff] = await Promise.all([
    db.user.findMany({ include: { role: true, activityScopes: true, member: true, staff: true }, orderBy: { name: "asc" } }),
    db.role.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { users: true } } } }),
    db.activity.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.staff.findMany({ where: { active: true }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }] }),
  ]);

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="h1">Usuarios</h1>
        {hasPerm(u, "members.manage") && (
          <Link href="/admin/socios/masivo" className="card flex flex-wrap items-center gap-3 hover:border-brand transition">
            <span className="flex-1 min-w-52">
              <span className="font-medium block">Agregar socios de forma masiva</span>
              <span className="text-sm text-muted">Pegá la planilla de inscriptos y se cargan todas las fichas de una vez. Se puede inscribir a todos en un grupo (por ejemplo, una colonia).</span>
            </span>
            <span className="btn btn-ghost btn-sm">Alta masiva →</span>
          </Link>
        )}
        <div className="space-y-2">
          {users.map((usr) => (
            <details key={usr.id} className="card py-3">
              <summary className="cursor-pointer flex flex-wrap items-center gap-3 text-sm">
                <span className="font-medium">{usr.name}</span>
                <span className="text-muted">{usr.email}</span>
                <span className="badge">{usr.role.name}</span>
                {usr.activityScopes.length > 0 && <span className="badge badge-accent">{usr.activityScopes.map((a) => a.name).join(", ")}</span>}
                {usr.member && <span className="badge">Socio #{usr.member.number}</span>}
                {usr.staff && <span className="badge badge-ok">Profesor</span>}
                {!usr.active && <span className="badge badge-danger">Inactivo</span>}
                {usr.lockedUntil && usr.lockedUntil > new Date() && <span className="badge badge-danger">Bloqueado</span>}
              </summary>
              <UserFields id={usr.id} roles={roles} activities={activities} staff={staff} u={{ ...usr, scopeIds: usr.activityScopes.map((a) => a.id), memberNumber: usr.member?.number, staffId: usr.staffId }} />
            </details>
          ))}
        </div>
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">+ Nuevo usuario</summary>
          <UserFields id={null} roles={roles} activities={activities} staff={staff} />
        </details>
      </section>

      <section className="space-y-3">
        <h2 className="h1">Roles y permisos</h2>
        {roles.map((r) => (
          <details key={r.id} className="card py-3">
            <summary className="cursor-pointer text-sm flex gap-3 items-center">
              <span className="font-medium">{r.name}</span><span className="text-muted">{r.description}</span><span className="badge">{r._count.users} usuarios</span>
            </summary>
            {r.key === "ADMIN" ? <p className="text-sm text-muted mt-3">Acceso total. No editable.</p> : <RoleFields r={r} />}
          </details>
        ))}
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">+ Nuevo rol</summary>
          <RoleFields />
        </details>
      </section>
    </div>
  );
}

function UserFields({ id, roles, activities, staff, u }: { id: string | null; roles: Role[]; activities: Activity[]; staff: Staff[]; u?: { name: string; email: string; roleId: string; active: boolean; scopeIds: string[]; memberNumber?: number; staffId?: string | null } }) {
  return (
    <ActionForm action={saveUser.bind(null, id)} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
      <Field label="Nombre"><input className="input" name="name" defaultValue={u?.name} required maxLength={200} /></Field>
      <Field label="Email"><input className="input" type="email" name="email" defaultValue={u?.email} required maxLength={500} /></Field>
      <Field label="Rol"><select className="input" name="roleId" defaultValue={u?.roleId}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
      <Field label={id ? "Nueva contraseña (vacío = no cambia)" : "Contraseña inicial"}><input className="input" type="password" name="password" autoComplete="new-password" minLength={10} maxLength={200} /></Field>
      <Field label="Nº de socio vinculado (rol Socio)"><input className="input" type="number" name="memberNumber" defaultValue={u?.memberNumber ?? ""} /></Field>
      <Field label="Ficha de profesor (para que tome asistencia)">
        <select className="input" name="staffId" defaultValue={u?.staffId ?? ""}>
          <option value="">— no es profesor —</option>
          {staff.map((p) => <option key={p.id} value={p.id}>{p.lastName}, {p.firstName}</option>)}
        </select>
      </Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={u?.active ?? true} /> Activo</label>
      <fieldset className="sm:col-span-2 lg:col-span-3">
        <span className="label">Limitar a áreas (vacío = todas)</span>
        <div className="flex flex-wrap gap-3 text-sm">
          {activities.map((a) => (
            <label key={a.id} className="flex items-center gap-1"><input type="checkbox" name="scopes" value={a.id} defaultChecked={u?.scopeIds.includes(a.id)} /> {a.name}</label>
          ))}
        </div>
      </fieldset>
    </ActionForm>
  );
}

function RoleFields({ r }: { r?: Role }) {
  return (
    <ActionForm action={saveRole.bind(null, r?.id ?? null)} className="grid sm:grid-cols-3 gap-3 mt-4">
      {!r && <Field label="Clave (ej. GUARDAVIDAS)"><input className="input" name="key" required maxLength={200} /></Field>}
      <Field label="Nombre"><input className="input" name="name" defaultValue={r?.name} required maxLength={200} /></Field>
      <Field label="Descripción"><input className="input" name="description" defaultValue={r?.description ?? ""} maxLength={1500} /></Field>
      <fieldset className="sm:col-span-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-sm">
        {Object.entries(PERMISSIONS).map(([k, label]) => (
          <label key={k} className="flex items-center gap-2"><input type="checkbox" name="permissions" value={k} defaultChecked={r?.permissions.includes(k)} /> {label}</label>
        ))}
      </fieldset>
    </ActionForm>
  );
}
