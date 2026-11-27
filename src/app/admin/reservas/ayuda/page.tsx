import { requirePermission } from "@/lib/session";
import { db } from "@/lib/db";
import { readRampSettings } from "@/lib/booking/rules";
import { ReservasTabs } from "../tabs";

export default async function Ayuda() {
  const u = await requirePermission("bookings.read");
  const ramp = await db.facility.findFirst({ where: { kind: "RAMP" }, select: { settings: true } });
  const rs = readRampSettings(ramp?.settings);
  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="h1">¿Cómo funciona una reserva?</h1>
      <ReservasTabs u={u} active="/admin/reservas/ayuda" />

      <div className="card space-y-3 text-sm leading-relaxed">
        <h2 className="h2 mt-2">Refugios (Dormilón y Yeti): el circuito completo</h2>
        <p>Los dos refugios funcionan igual; cambia la capacidad (Dormilón 15, Yeti 6). Cada uno tiene su configuración, tarifas, cierres y código de candado propios.</p>
        <ol className="list-decimal pl-5 space-y-2">
          <li><b>El titular reserva</b>: no socio en <code>/reservas/dormilon</code> o <code>/reservas/yeti</code> (sin cuenta) o socio desde su portal. Elige la fecha (sólo las habilitadas), carga la <b>nómina con DNI</b> y acepta el reglamento. El sistema calcula el precio: <b>los socios CAVLA se detectan solos por DNI</b> contra el padrón de socios activos; si alguien dice “socio CAB”, se le cobra tarifa socio pero la reserva queda marcada <b>a verificar</b>.</li>
          <li><b>Se retiene el lugar</b> (estado <i>Pendiente de pago</i>) durante el plazo configurado (24 h por defecto, nunca después del horario de corte). Si no paga, vence solo y se libera.</li>
          <li><b>Pago</b>: el titular transfiere y <b>sube el comprobante</b> en su reserva. Te aparece en la Bandeja como <i>Comprobante a validar</i>. Abrís la reserva → Pagos → <b>Ver</b> el comprobante → <b>Aprobar</b> (o Rechazar). Al aprobarse el total, pasa a <b>Confirmada</b>. También podés <b>Registrar pago</b> manual (efectivo, transferencia que llegó por otro canal).</li>
          <li><b>Registro de trekking PNNH</b>: el titular lo hace hasta 48 h antes y sube el comprobante. En la reserva tocás <b>Validar registro de trekking</b>.</li>
          <li><b>Código del candado</b>: con pago completo y trekking validado aparece en la Bandeja como <i>Liberar código</i>. Tocás <b>Liberar código al titular</b> y el titular lo ve en su reserva. El código vigente se carga en Configuración (no se muestra por seguridad).</li>
          <li><b>El día</b>: Check-in → Finalizar. Si no se presentó, <i>No se presentó</i>.</li>
        </ol>

        <h2 className="h2 mt-2">Reglas cargadas (editables en Configuración)</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Dormilón 15 lugares, Yeti 6 · 1 pernocte por grupo · menores de 10 sin cargo.</li>
          <li>Se reserva hasta las <b>13 h del día hábil anterior</b> (fines de semana y feriados: hasta el viernes/día hábil previo). Los feriados se cargan en Configuración.</li>
          <li>El <b>día 15</b> de cada mes se habilita el mes siguiente.</li>
          <li>Una misma persona (DNI) no puede figurar en dos reservas la misma noche. Máximo 3 reservas impagas por conexión (anti-abuso).</li>
          <li>El staff puede cargar reservas fuera de la ventana pública (Nueva reserva refugio), pero nunca por encima de la capacidad.</li>
        </ul>

        <h2 className="h2 mt-2">Barlovento: parcelas</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>13 parcelas numeradas, cada una con parrilla <b>opcional y paga</b>.</li>
          <li>Las parcelas se asignan por <b>día completo</b> (la cancha de vóley, en cambio, por horario). En <b>Barlovento</b> elegís el día, tocás una parcela <b>verde</b> (libre) en el mapa y cargás el responsable: nº de socio (se completa nombre y DNI solo) o nombre, DNI y teléfono si no es socio. Opcional: personas y parrilla.</li>
          <li>Abajo queda la <b>planilla del día</b>: parcela, horario, responsable, DNI, personas, parrilla, cobro y estado. Desde cada fila cobrás (Registrar pago) y hacés check-in.</li>
          <li>Los socios pueden pedir parcela desde su portal: ven sólo libre/ocupada (no los nombres de otros socios).</li>
        </ul>

        <h2 className="h2 mt-2">Rampa del Náutico (botado / varado)</h2>
        <ol className="list-decimal pl-5 space-y-1">
          <li><b>Solicitud</b> (web <code>/reservas/rampa</code>, portal del socio o carga del club): fecha, operación, embarcación (nombre, matrícula/REY, eslora, manga), vehículo, personas y aceptación de las condiciones. Puede proponer un turno libre de {rs.slotMinutes} min, que queda retenido.</li>
          <li><b>El club confirma</b> (hasta 72 h) en <i>Rampa náutica</i>: confirma el turno propuesto o asigna otro. Pasa a <i>pendiente de pago</i>.</li>
          <li><b>Pago</b>: 4 cuotas sociales por maniobra. Con el pago aprobado el turno queda <b>confirmado</b>. Validá también la <b>póliza de seguro RC</b> (no repetición a favor del CAVLA).</li>
          <li><b>Maniobra</b>: check-in → finalizar. Si excede los {rs.slotMinutes} min, <b>Cargar excedente</b> (4 cuotas por cada {rs.slotMinutes} min extra) y registrar el cobro.</li>
          <li>El estacionamiento es exclusivo de socios y los trailers se retiran después de la maniobra.</li>
        </ol>

        <h2 className="h2 mt-2">Cancelaciones y reintegros</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>El titular puede cancelar hasta el horario de corte. Si ya había pagado, la reserva queda marcada <b>a revisar (reintegro)</b> en la Bandeja.</li>
          <li>El staff puede cancelar en cualquier momento indicando el motivo. Todo queda en la auditoría.</li>
        </ul>

        <h2 className="h2 mt-2">Pagos online (Mercado Pago)</h2>
        <p>Preparado: cuando el club tenga credenciales de Mercado Pago, se activa con <code>PAYMENT_PROVIDER=mercadopago</code>. El titular ve “Pagar con Mercado Pago”, paga, y la reserva se confirma sola por webhook (sin validar comprobantes a mano).</p>
      </div>
    </div>
  );
}
