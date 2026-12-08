import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { credentialToken, qrSvg } from "@/lib/credencial";

/* eslint-disable @next/next/no-img-element -- imagen servida por URL firmada */
export default async function Credencial() {
  const u = await requireUser();
  if (!u.memberId) return <p className="card">Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.</p>;
  const m = await db.member.findUniqueOrThrow({ where: { id: u.memberId } });
  const [token, info] = await Promise.all([
    credentialToken(m.id),
    db.clubInfo.findUnique({ where: { id: "club" }, select: { name: true, shortName: true } }),
  ]);
  const url = `${process.env.APP_URL ?? ""}/verificar/${token}`;
  const svg = await qrSvg(url);
  const vigente = m.status === "ACTIVO";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Mi credencial</h1>
        <p className="text-sm text-muted mt-1">Mostrá este código en la sede, en los refugios o en Barlovento. Quien lo escanee ve si tu credencial está vigente.</p>
      </div>

      <div className="card max-w-md mx-auto space-y-4">
        <div className="flex items-center gap-4">
          {m.photoFileId
            ? <img src={`/api/files/${m.photoFileId}`} alt={`${m.firstName} ${m.lastName}`} className="w-20 h-20 rounded-full object-cover border border-border" />
            : <span className="w-20 h-20 rounded-full bg-brand-50 text-brand grid place-items-center text-2xl font-semibold">{m.firstName[0]}{m.lastName[0]}</span>}
          <div className="min-w-0">
            <div className="h2 truncate">{m.firstName} {m.lastName}</div>
            <div className="text-sm text-muted">Socio nº {m.number} · {m.category}</div>
            <span className={`badge ${vigente ? "badge-ok" : "badge-danger"} mt-1`}>{vigente ? "Vigente" : m.status}</span>
          </div>
        </div>

        <div className="flex justify-center [&>svg]:w-56 [&>svg]:h-56" dangerouslySetInnerHTML={{ __html: svg }} />

        <p className="text-xs text-muted text-center">
          {info?.shortName ?? "CAVLA"} · {info?.name ?? "Club Andino Villa La Angostura"}
        </p>
      </div>

      {!m.photoFileId && (
        <p className="card text-sm text-muted max-w-md mx-auto">
          Todavía no tenés foto en la credencial. La carga secretaría: acercate o escribinos y la sumamos.
        </p>
      )}
    </div>
  );
}
