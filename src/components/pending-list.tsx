import Link from "next/link";
import type { PendingTask } from "@/lib/pending";

const STYLE: Record<string, { dot: string; label: string; text: string }> = {
  URGENTE: { dot: "bg-danger", label: "Urgente", text: "text-danger" },
  HOY: { dot: "bg-accent", label: "Hoy", text: "text-accent" },
  AVISO: { dot: "bg-muted", label: "Aviso", text: "text-muted" },
};

export function PendingList({ tasks, showArea = true, title = "Pendientes" }: { tasks: PendingTask[]; showArea?: boolean; title?: string }) {
  return (
    <section className="card p-0 overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3 border-b border-border">
        <h2 className="h2">{title}</h2>
        {tasks.length === 0 ? <span className="badge badge-ok">✓ Todo al día</span> : <span className="text-xs text-muted">{tasks.length} {tasks.length === 1 ? "tarea" : "tareas"}</span>}
      </div>
      {tasks.length > 0 && (
        <ul className="divide-y divide-border">
          {tasks.map((t) => {
            const s = STYLE[t.priority];
            return (
              <li key={t.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                <span className={`flex items-center gap-2 w-24 shrink-0 text-xs font-semibold uppercase ${s.text}`}><span className={`w-2.5 h-2.5 rounded-full ${s.dot}`} />{s.label}</span>
                <div className="flex-1 min-w-52">
                  <div className="text-sm font-medium">{t.text}</div>
                  {t.detail && <div className="text-xs text-muted">{t.detail}</div>}
                </div>
                {showArea && t.area && <span className="badge" style={{ background: `${t.area.color}1a`, color: t.area.color }}>{t.area.name}</span>}
                <Link href={t.href} className={`btn btn-sm ${t.priority === "AVISO" ? "btn-ghost" : ""}`}>{t.cta} →</Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
