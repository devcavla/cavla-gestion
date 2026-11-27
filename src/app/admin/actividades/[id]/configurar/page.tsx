import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { ActivityForm } from "../../activity-form";

export default async function EditActivity({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("activities.manage");
  const a = await db.activity.findUnique({ where: { id: (await params).id } });
  if (!a) notFound();
  return (<div className="space-y-4"><Link href={`/admin/actividades/${a.id}`} className="link text-sm">← {a.name}</Link><h1 className="h1">Configurar · {a.name}</h1><ActivityForm a={a} /></div>);
}
