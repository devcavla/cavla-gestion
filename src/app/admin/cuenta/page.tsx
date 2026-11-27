import { requireUser } from "@/lib/session";
import { PasswordForm } from "@/components/password-form";

export default async function Account() {
  const u = await requireUser();
  return (
    <div className="space-y-4">
      <h1 className="h1">Mi cuenta</h1>
      <p className="text-sm">{u.name} · {u.email} · <span className="badge">{u.role.name}</span></p>
      <PasswordForm />
    </div>
  );
}
