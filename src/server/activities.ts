"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { assertActivityInScope } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { run, type ActionState } from "@/lib/action";
import { lines, optStr, reqStr, checkbox } from "@/lib/form";

const schema = z.object({
  name: reqStr(),
  description: optStr,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  active: checkbox,
  tracksAttendance: checkbox,
});

export async function saveActivity(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("activities.manage", { action: true });
    const d = schema.parse({ name: fd.get("name"), description: fd.get("description"), color: fd.get("color"), active: fd.get("active"), tracksAttendance: fd.get("tracksAttendance") });
    const data = { ...d, staffLevels: lines(fd.get("staffLevels")), studentLevels: lines(fd.get("studentLevels")) };
    if (id) {
      assertActivityInScope(u, id);
      await db.activity.update({ where: { id }, data });
      await audit(u.id, "activity.update", "Activity", id, data);
    } else {
      if (scopedActivityIds(u)) throw new Error("No autorizado"); // crear áreas: sólo usuarios sin alcance
      const slug = z.string().regex(/^[a-z0-9-]+$/, "slug: minúsculas y guiones").parse(fd.get("slug"));
      const a = await db.activity.create({ data: { ...data, slug } });
      await audit(u.id, "activity.create", "Activity", a.id, data);
    }
    revalidatePath("/admin/actividades");
  });
}
