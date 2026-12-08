import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveBenefit, deleteBenefit } from "@/server/community";
import { BENEFIT_CATEGORIES } from "@/lib/community";
import { fmtDay } from "@/lib/dates";
import type { Benefit } from "@prisma/client";

/* eslint-disable @next/next/no-img-element -- imágenes servidas por URL firmada */
function Fields({ b }: { b?: Benefit }) {
  return (
    <ActionForm action={saveBenefit.bind(null, b?.id ?? null)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
      <Field label="Comercio"><input className="input" name="business" defaultValue={b?.business} required maxLength={200} /></Field>
      <Field label="Beneficio"><input className="input" name="title" defaultValue={b?.title} required placeholder="20% de descuento" maxLength={200} /></Field>
      <Field label="Categoría">
        <select className="input" name="category" defaultValue={b?.category ?? ""}>
          <option value="">—</option>
          {BENEFIT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Orden"><input className="input" type="number" name="order" defaultValue={b?.order ?? 0} /></Field>
      <Field label="Descripción" className="sm:col-span-2"><input className="input" name="description" defaultValue={b?.description ?? ""} maxLength={1500} /></Field>
      <Field label="Cómo usarlo" className="sm:col-span-2"><input className="input" name="howTo" defaultValue={b?.howTo ?? ""} placeholder="Presentando la credencial de socio" maxLength={200} /></Field>
      <Field label="Dirección"><input className="input" name="address" defaultValue={b?.address ?? ""} maxLength={500} /></Field>
      <Field label="Teléfono"><input className="input" name="phone" defaultValue={b?.phone ?? ""} maxLength={200} /></Field>
      <Field label="WhatsApp"><input className="input" name="whatsapp" defaultValue={b?.whatsapp ?? ""} maxLength={500} /></Field>
      <Field label="Instagram"><input className="input" name="instagram" defaultValue={b?.instagram ?? ""} maxLength={500} /></Field>
      <Field label="Sitio web"><input className="input" name="website" defaultValue={b?.website ?? ""} maxLength={500} /></Field>
      <Field label="Vigente desde"><input className="input" type="date" name="validFrom" defaultValue={b?.validFrom ? fmtDay(b.validFrom) : ""} /></Field>
      <Field label="Vigente hasta"><input className="input" type="date" name="validUntil" defaultValue={b?.validUntil ? fmtDay(b.validUntil) : ""} /></Field>
      <Field label={b?.imageFileId ? "Reemplazar imagen" : "Imagen"}><input className="text-sm" type="file" name="file" accept="image/jpeg,image/png,image/webp" /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={b?.featured ?? false} /> Destacado</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={b?.active ?? true} /> Activo</label>
    </ActionForm>
  );
}

export default async function AdminBeneficios() {
  await requirePermission("club.manage");
  const benefits = await db.benefit.findMany({ orderBy: [{ active: "desc" }, { featured: "desc" }, { order: "asc" }, { business: "asc" }] });
  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Beneficios socio CAVLA</h1>
        <p className="text-sm text-muted mt-1">Descuentos de comercios adheridos. Los socios los ven en su portal.</p>
      </div>

      <details className="card">
        <summary className="cursor-pointer font-medium text-brand">+ Nuevo beneficio</summary>
        <Fields />
      </details>

      <div className="space-y-2">
        {benefits.map((b) => (
          <details key={b.id} className="card py-3">
            <summary className="cursor-pointer flex flex-wrap items-center gap-3 text-sm">
              {b.imageFileId && <img src={`/api/files/${b.imageFileId}`} alt="" className="w-12 h-12 rounded object-cover" />}
              <span className="font-medium">{b.business}</span>
              <span className="text-muted">{b.title}</span>
              {b.category && <span className="badge">{b.category}</span>}
              {b.featured && <span className="badge badge-accent">Destacado</span>}
              {!b.active && <span className="badge badge-danger">Inactivo</span>}
              {b.validUntil && b.validUntil < new Date() && <span className="badge badge-danger">Vencido</span>}
            </summary>
            <Fields b={b} />
            <ActionForm action={deleteBenefit.bind(null, b.id)} submit="Eliminar" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar el beneficio de ${b.business}?`} className="mt-3" />
          </details>
        ))}
        {benefits.length === 0 && <p className="card text-sm text-muted">Todavía no hay beneficios cargados.</p>}
      </div>
    </div>
  );
}
