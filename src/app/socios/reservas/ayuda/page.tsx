import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { readSettings, readRampSettings } from "@/lib/booking/rules";

/** Cómo reservar, contado para el socio. Los números salen de la configuración real del club. */
export default async function AyudaReservas() {
  await requireUser();
  const facilities = await db.facility.findMany({
    where: { active: true },
    include: { _count: { select: { units: true } } },
    orderBy: { name: "asc" },
  });
  const refugios = facilities.filter((f) => f.kind === "LODGING");
  const barlovento = facilities.find((f) => f.kind === "DAY_USE");
  const rampa = facilities.find((f) => f.kind === "RAMP");
  const s = readSettings(refugios[0]?.settings);
  const rs = readRampSettings(rampa?.settings);

  return (
    <div className="space-y-5">
      <div className="card bg-brand-50">
        <h1 className="h1">¿Cómo reservo?</h1>
        <p className="text-sm text-muted mt-1">
          Todo lo que el club reserva, con las reglas que están cargadas hoy en el sistema.
          Si algo no te cierra, escribinos: secretaría te lo resuelve.
        </p>
      </div>

      {refugios.length > 0 && (
        <section className="card space-y-3 text-sm leading-relaxed">
          <h2 className="h2">Refugios</h2>
          <p className="text-muted">
            {refugios.map((f) => `${f.name} (${f.capacity} lugares)`).join(" · ")}. Se reserva por noche y para todo el grupo.
          </p>
          <ol className="list-decimal pl-5 space-y-2">
            <li><b>Elegís la fecha</b> entre las habilitadas y cargás la <b>nómina con el DNI de cada persona</b>. El sistema reconoce solo quiénes son socios y aplica la tarifa que corresponde.</li>
            <li><b>Te guardamos el lugar {s.holdHours} horas</b> sin pagar. Si no llega el pago, se libera y lo puede tomar otro.</li>
            <li><b>Pagás por transferencia y subís el comprobante</b> desde tu reserva. El club lo valida y la reserva pasa a confirmada.</li>
            <li><b>Registro de trekking del Parque</b> (PNNH): lo hacés hasta 48 horas antes y subís el comprobante en la misma pantalla.</li>
            <li><b>El código del candado</b> aparece en tu reserva cuando el pago está completo y el registro validado. No lo compartas fuera de tu grupo.</li>
          </ol>
          <div className="rounded-lg bg-brand-50 p-3 space-y-1">
            <p className="font-medium">Las reglas que más preguntan:</p>
            <ul className="list-disc pl-5 space-y-1 text-muted">
              <li>Se reserva hasta las <b>{s.cutoffHour} h del día hábil anterior</b>. Para un fin de semana o un feriado, el límite es el último día hábil previo.</li>
              <li>El <b>día {s.openNextMonthDay}</b> de cada mes se habilita el mes siguiente.</li>
              <li><b>Un pernocte por grupo</b> y los menores de {s.minorAge} años no abonan.</li>
              <li>Una misma persona no puede estar en dos reservas la misma noche.</li>
            </ul>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {refugios.map((f) => (
              <Link key={f.id} href={`/socios/reservas/nueva?r=${f.slug}`} className="btn btn-ghost btn-sm">Reservar {f.name}</Link>
            ))}
          </div>
        </section>
      )}

      {barlovento && (
        <section className="card space-y-3 text-sm leading-relaxed">
          <h2 className="h2">{barlovento.name}</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Hay <b>{barlovento._count.units} parcelas numeradas</b>, cada una con parrilla (la parrilla es opcional y se abona aparte).</li>
            <li>Se toman <b>por día completo</b>: elegís el día, tocás una parcela libre en el mapa y listo.</li>
            <li>En el mapa ves sólo <b>libre u ocupada</b>: por privacidad, no se muestran los nombres de los demás socios.</li>
          </ul>
          <Link href="/socios/barlovento" className="btn btn-ghost btn-sm">Elegir una parcela</Link>
        </section>
      )}

      {rampa && (
        <section className="card space-y-3 text-sm leading-relaxed">
          <h2 className="h2">Rampa náutica</h2>
          <ol className="list-decimal pl-5 space-y-2">
            <li><b>Pedís el turno</b> con los datos de la embarcación (nombre, matrícula o REY, eslora y manga), el vehículo y cuántos van. Podés proponer un turno libre de <b>{rs.slotMinutes} minutos</b>, que te queda reservado mientras el club responde.</li>
            <li><b>El club confirma</b> el turno propuesto o te asigna otro.</li>
            <li><b>Pagás la maniobra</b> y subís el comprobante, igual que en los refugios. También te piden la <b>póliza de seguro</b> con cláusula de no repetición a favor del CAVLA.</li>
            <li><b>El día de la maniobra</b>, si te pasás de los {rs.slotMinutes} minutos se cobra el excedente. El estacionamiento es sólo para socios y el trailer se retira después.</li>
          </ol>
          <Link href="/socios/rampa" className="btn btn-ghost btn-sm">Pedir turno de rampa</Link>
        </section>
      )}

      <section className="card space-y-3 text-sm leading-relaxed">
        <h2 className="h2">Pagos y cancelaciones</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>El pago es por <b>transferencia</b>: subís el comprobante en tu reserva y el club lo valida. No hace falta mandarlo por WhatsApp.</li>
          <li>Podés <b>cancelar vos mismo</b> hasta el horario límite de esa reserva, desde la reserva.</li>
          <li>Si cancelás y ya habías pagado, <b>el club se contacta por el reintegro</b>: queda marcado para revisar.</li>
          <li>Todas tus reservas, con su estado y su código, están en <Link href="/socios/reservas" className="link">Mis reservas</Link>.</li>
        </ul>
      </section>
    </div>
  );
}
