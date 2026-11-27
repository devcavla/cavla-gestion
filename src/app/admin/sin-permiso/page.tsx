import Link from "next/link";
import { requireStaffArea } from "@/lib/session";

export default async function SinPermiso() {
  const u = await requireStaffArea();
  return (
    <div className="card max-w-lg space-y-3">
      <h1 className="h1">No tenés permiso para esta sección</h1>
      <p className="text-sm">
        Tu rol es <b>{u.role.name}</b>{u.activityScopes.length > 0 && <> y tenés acceso a {u.activityScopes.map((a) => a.name).join(", ")}</>}.
        Si necesitás entrar acá, pedíselo a un administrador del club.
      </p>
      <Link href="/admin" className="btn">Volver al inicio</Link>
    </div>
  );
}
