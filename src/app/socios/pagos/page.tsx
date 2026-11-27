import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default async function Pagos() {
  const u = await requireUser();
  const [info, member] = await Promise.all([
    db.clubInfo.findUnique({ where: { id: "club" } }),
    u.memberId ? db.member.findUnique({ where: { id: u.memberId } }) : null,
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Cuotas y pagos</h1>
        <p className="text-sm text-muted mt-1">Tu estado de cuenta, las cuotas y los pagos se gestionan en el sistema del club.</p>
      </div>

      <div className="card border-accent space-y-2">
        <h2 className="h2">De dónde sale esta información</h2>
        <p className="text-sm">
          Las cuotas y los pagos del club se administran en <b>Brio</b>, el sistema de gestión de socios.
          Este sistema <b>no gestiona dinero de socios</b>: no cobra, no genera cuotas y no guarda datos de tarjetas.
        </p>
        <p className="text-sm text-muted">
          Para consultar tu estado de cuenta, pagar una cuota o ver tus comprobantes, entrá a Brio con tu usuario de socio.
        </p>
        {info?.brioNote && <p className="text-sm whitespace-pre-line">{info.brioNote}</p>}
        {info?.brioUrl ? (
          <a className="btn btn-accent w-fit" href={info.brioUrl} target="_blank" rel="noopener noreferrer">Ir a mi cuenta en Brio ↗</a>
        ) : (
          <p className="text-sm text-muted">El club todavía no cargó el enlace a Brio. Consultá en secretaría.</p>
        )}
      </div>

      {member && (
        <div className="card space-y-1 text-sm">
          <h2 className="h2 mb-1">Tu ficha de socio</h2>
          <p>Socio nº <b>{member.number}</b> · {member.firstName} {member.lastName}</p>
          <p>Categoría: {member.category}</p>
          <p>Estado: <span className={`badge ${member.status === "ACTIVO" ? "badge-ok" : "badge-danger"}`}>{member.status}</span></p>
          <p className="text-xs text-muted pt-2">
            El estado refleja lo que figura en el padrón del club. Si creés que hay un error o ya regularizaste tu cuota en Brio,
            escribinos{info?.email ? <> a <a className="link" href={`mailto:${info.email}`}>{info.email}</a></> : " a secretaría"}.
          </p>
        </div>
      )}

      <div className="card text-sm">
        <h2 className="h2 mb-2">Qué sí se paga por este sistema</h2>
        <p className="text-muted">
          Las <b>reservas</b> del refugio, de Barlovento y los turnos de rampa se abonan desde tus reservas, por transferencia
          o con el medio de pago que habilite el club. Eso no reemplaza la cuota social, que sigue en Brio.
        </p>
      </div>
    </div>
  );
}
