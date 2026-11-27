import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { MemberForm } from "../member-form";

export default async function NewMember() {
  await requirePermission("members.manage");
  const last = await db.member.aggregate({ _max: { number: true } });
  return (<div className="space-y-4"><h1 className="h1">Nuevo socio</h1><MemberForm nextNumber={(last._max.number ?? 0) + 1} /></div>);
}
