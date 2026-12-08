import { db } from "@/lib/db";
import { readCredentialToken } from "@/lib/credencial";

/* eslint-disable @next/next/no-img-element -- la foto se sirve validando el mismo código */
/**
 * Página pública a la que lleva el QR de la credencial.
 * Muestra lo justo para controlar en la puerta: foto, nombre, nº de socio y si está vigente.
 */
export default async function Verificar({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const memberId = await readCredentialToken(token);
  const m = memberId
    ? await db.member.findUnique({ where: { id: memberId }, select: { number: true, firstName: true, lastName: true, category: true, status: true, photoFileId: true } })
    : null;

  if (!m) {
    return (
      <main className="min-h-screen grid place-items-center p-6 bg-danger/10">
        <div className="card max-w-sm w-full text-center space-y-2">
          <div className="text-4xl">⚠️</div>
          <h1 className="h1">Credencial no válida</h1>
          <p className="text-sm text-muted">Este código no corresponde a una credencial del club, o ya venció. Pedí que lo vuelvan a generar desde el portal del socio.</p>
        </div>
      </main>
    );
  }

  const vigente = m.status === "ACTIVO";
  return (
    <main className={`min-h-screen grid place-items-center p-6 ${vigente ? "bg-ok/10" : "bg-danger/10"}`}>
      <div className="card max-w-sm w-full text-center space-y-3">
        {m.photoFileId
          ? <img src={`/verificar/${token}/foto`} alt={`${m.firstName} ${m.lastName}`} className="w-28 h-28 rounded-full object-cover mx-auto border border-border" />
          : <span className="w-28 h-28 rounded-full bg-brand-50 text-brand grid place-items-center text-3xl font-semibold mx-auto">{m.firstName[0]}{m.lastName[0]}</span>}
        <div>
          <h1 className="h1">{m.firstName} {m.lastName}</h1>
          <p className="text-sm text-muted">Socio nº {m.number} · {m.category}</p>
        </div>
        <p className={`text-lg font-semibold ${vigente ? "text-ok" : "text-danger"}`}>
          {vigente ? "✓ Credencial vigente" : "✕ Credencial no vigente"}
        </p>
        {!vigente && <p className="text-sm text-muted">Estado: {m.status}. Consultá en secretaría.</p>}
        <p className="text-xs text-muted">Club Andino Villa La Angostura</p>
      </div>
    </main>
  );
}
