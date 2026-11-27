import { requirePermission } from "@/lib/session";
import { ActivityForm } from "../activity-form";

export default async function NewActivity() {
  await requirePermission("activities.manage");
  return (<div className="space-y-4"><h1 className="h1">Nueva área</h1><ActivityForm /></div>);
}
