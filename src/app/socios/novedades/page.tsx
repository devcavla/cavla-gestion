import { requireUser } from "@/lib/session";
import { publishedUpdates, monthSummary, monthsAgo, UPDATE_STATUS } from "@/lib/updates";
import { displayDay } from "@/lib/dates";

/* eslint-disable @next/next/no-img-element -- imágenes servidas por URL firmada */
export default async function Novedades() {
  await requireUser();
  const [summary, recent, older] = await Promise.all([
    monthSummary(),
    publishedUpdates(monthsAgo(1)),
    publishedUpdates(undefined, 40),
  ]);
  const recentIds = new Set(recent.map((r) => r.id));
  const previous = older.filter((u) => !recentIds.has(u.id));

  const Card = ({ u }: { u: (typeof recent)[number] }) => {
    const st = UPDATE_STATUS[u.status];
    return (
      <article className="card space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`badge ${st.cls}`}>{st.label}</span>
          {u.activity && <span className="badge" style={{ background: `${u.activity.color}1a`, color: u.activity.color }}>{u.activity.name}</span>}
          <span className="text-xs text-muted ml-auto">{displayDay(u.happenedAt)}</span>
        </div>
        <h3 className="h2">{u.title}</h3>
        {u.summary && <p className="text-sm font-medium">{u.summary}</p>}
        {u.body && <p className="text-sm whitespace-pre-line text-muted">{u.body}</p>}
        {u.photos.length > 0 && (
          <div className={`grid gap-2 ${u.photos.length === 1 ? "" : "sm:grid-cols-2"}`}>
            {u.photos.map((p) => (
              <figure key={p.id}>
                <img src={`/api/files/${p.fileId}`} alt={p.caption ?? u.title} className="w-full h-52 object-cover rounded-lg border border-border" loading="lazy" />
                {p.caption && <figcaption className="text-xs text-muted mt-1">{p.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-5">
      <div className="card bg-accent-50 border-accent">
        <h1 className="h1">¡Lo que venimos haciendo este último mes!</h1>
        <p className="text-sm text-muted mt-1">El club se mueve gracias a los socios. Esto es en lo que estuvimos trabajando.</p>
      </div>

      {summary.items.length > 0 && (
        <section className="card">
          <h2 className="h2 mb-3 capitalize">Resumen de {summary.month}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {summary.items.map((i) => (
              <div key={i.label}>
                <div className="text-2xl font-semibold text-brand">{i.n}</div>
                <div className="text-xs text-muted leading-tight">{i.label}</div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted mt-3">Son datos del sistema: reservas, clases, eventos y obras cargadas durante el mes.</p>
        </section>
      )}

      {recent.length === 0 ? (
        <p className="card text-sm text-muted">Todavía no hay avances publicados este mes.</p>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">{recent.map((u) => <Card key={u.id} u={u} />)}</div>
      )}

      {previous.length > 0 && (
        <section className="space-y-4">
          <h2 className="h2">Antes</h2>
          <div className="grid lg:grid-cols-2 gap-4">{previous.map((u) => <Card key={u.id} u={u} />)}</div>
        </section>
      )}
    </div>
  );
}
