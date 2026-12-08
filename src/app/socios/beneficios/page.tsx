import Link from "next/link";
import { requireUser } from "@/lib/session";
import { activeBenefits } from "@/lib/community";
import { displayDay } from "@/lib/dates";

/* eslint-disable @next/next/no-img-element -- imágenes servidas por URL firmada */
export default async function Beneficios({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const q = (await searchParams).q?.trim() || undefined;
  const { featured, all } = await activeBenefits(q);

  const Card = ({ b, big }: { b: (typeof all)[number]; big?: boolean }) => (
    <div className={`card p-0 overflow-hidden flex flex-col ${big ? "" : ""}`}>
      {b.imageFileId
        ? <img src={`/api/files/${b.imageFileId}`} alt={b.business} className={`w-full object-cover ${big ? "h-44" : "h-32"}`} loading="lazy" />
        : <div className={`w-full bg-brand-50 grid place-items-center text-brand font-semibold ${big ? "h-44" : "h-32"}`}>{b.business}</div>}
      <div className="p-4 space-y-1 flex-1 flex flex-col">
        <div className="font-semibold text-brand-dark">{b.title}</div>
        <div className="text-sm">{b.business}</div>
        {b.category && <span className="badge w-fit">{b.category}</span>}
        {b.description && <p className="text-xs text-muted">{b.description}</p>}
        {b.howTo && <p className="text-xs"><b>Cómo usarlo:</b> {b.howTo}</p>}
        <div className="flex flex-wrap gap-3 text-xs pt-1 mt-auto">
          {b.whatsapp && <a className="link" href={`https://wa.me/${b.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {b.instagram && <a className="link" href={b.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
          {b.website && <a className="link" href={b.website} target="_blank" rel="noopener noreferrer">Web</a>}
          {b.phone && <span className="text-muted">{b.phone}</span>}
        </div>
        {b.address && <p className="text-xs text-muted">📍 {b.address}</p>}
        {b.validUntil && <p className="text-[11px] text-muted">Vigente hasta {displayDay(b.validUntil)}</p>}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Beneficios socio CAVLA</h1>
        <p className="text-sm text-muted mt-1">Descuentos en comercios adheridos, presentando tu credencial de socio.</p>
      </div>

      <form className="card">
        <label className="label">Buscá por comercio o beneficio</label>
        <div className="flex gap-2">
          <input className="input" name="q" defaultValue={q} placeholder="Ej: gimnasio, café, esquí…" maxLength={200} />
          <button className="btn">Buscar</button>
          {q && <Link href="/socios/beneficios" className="btn btn-ghost">Limpiar</Link>}
        </div>
      </form>

      {!q && featured.length > 0 && (
        <section>
          <h2 className="text-xs font-semibold text-muted tracking-wide uppercase mb-2">Destacados</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{featured.map((b) => <Card key={b.id} b={b} big />)}</div>
        </section>
      )}

      <section>
        <h2 className="text-xs font-semibold text-muted tracking-wide uppercase mb-2">{q ? `Resultados (${all.length})` : "Beneficios activos"}</h2>
        {all.length === 0 ? (
          <p className="card text-sm text-muted">{q ? "No encontramos beneficios con esa búsqueda." : "Todavía no hay beneficios cargados."}</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{all.map((b) => <Card key={b.id} b={b} />)}</div>
        )}
      </section>
    </div>
  );
}
