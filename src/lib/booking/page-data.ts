import "server-only";
import { db } from "../db";
import { addDays } from "../dates";
import { availability, currentRates } from "./engine";
import { arDay, lastBookableDay, readSettings } from "./rules";

/** Datos para el formulario de alojamiento: fechas (hasta el último día habilitado) y tarifas vigentes */
export async function lodgingFormData(slug: string, opts: { staff?: boolean } = {}) {
  const f = await db.facility.findUnique({ where: { slug } });
  if (!f || f.kind !== "LODGING") return null;
  const s = readSettings(f.settings);
  const from = arDay(new Date());
  const last = lastBookableDay(new Date(), s);
  const to = addDays(opts.staff ? addDays(last, 60) : last, 1);
  const days = (await availability(f.id, from, to)).filter((d) => opts.staff || d.bookable || d.free === 0);
  const r = await currentRates(f.id, from);
  return { facility: f, settings: s, days, rates: { socio: r.SOCIO ?? 0, noSocio: r.NO_SOCIO ?? 0, menor: r.MENOR_NO_SOCIO ?? 0 } };
}
