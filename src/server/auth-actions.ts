"use server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, destroySession, getCurrentUser } from "@/lib/session";
import { audit } from "@/lib/audit";
import { verifyCaptcha } from "@/lib/recaptcha";

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
// Hash de relleno para igualar tiempos cuando el email no existe
let DUMMY_HASH: string | undefined;
const dummyHash = () => (DUMMY_HASH ??= bcrypt.hashSync("no-user-placeholder", 12));

const schema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

export async function loginAction(_: { error?: string } | undefined, fd: FormData) {
  const parsed = schema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  const generic = { error: "Email o contraseña incorrectos" };
  if (!parsed.success) return generic;

  // Captcha antes de tocar la base: si está apagado, pasa de largo
  const captcha = await verifyCaptcha(typeof fd.get("captcha") === "string" ? String(fd.get("captcha")) : null);
  if (!captcha.ok) {
    await audit(null, "auth.captcha_failed", "User", "login", { reason: captcha.reason, score: captcha.score });
    return { error: "No pudimos verificar que no seas un robot. Recargá la página y probá de nuevo." };
  }
  const { email, password } = parsed.data;

  const user = await db.user.findUnique({ where: { email }, include: { role: true } });
  if (!user) {
    await bcrypt.compare(password, dummyHash());
    return generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { error: "Cuenta bloqueada temporalmente por intentos fallidos. Probá más tarde." };
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok || !user.active) {
    const fails = user.failedLogins + 1;
    await db.user.update({
      where: { id: user.id },
      data: fails >= MAX_FAILS ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60000) } : { failedLogins: fails },
    });
    await audit(user.id, "auth.login_failed", "User", user.id);
    return generic;
  }
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await createSession(user.id, user.sessionVersion);
  await audit(user.id, "auth.login", "User", user.id);

  const next = String(fd.get("next") ?? "");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : null;
  if (user.role.key === "SOCIO") redirect(safeNext?.startsWith("/socios") ? safeNext : "/socios");
  // El profesor arranca en sus clases; si tiene permisos de gestión, desde ahí entra al backoffice
  if (user.staffId && user.role.key === "PROFESOR") redirect(safeNext ?? "/profesor");
  redirect(safeNext ?? "/admin");
}

export async function logoutAction() {
  const u = await getCurrentUser();
  if (u) await audit(u.id, "auth.logout", "User", u.id);
  await destroySession();
  redirect("/login");
}

const pwSchema = z.object({
  current: z.string().min(1),
  next: z.string().min(10, "La nueva contraseña debe tener al menos 10 caracteres").max(200),
});

export async function changePasswordAction(_: { error?: string; ok?: boolean } | undefined, fd: FormData) {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  const p = pwSchema.safeParse({ current: fd.get("current"), next: fd.get("next") });
  if (!p.success) return { error: p.error.issues[0].message };
  const full = await db.user.findUniqueOrThrow({ where: { id: u.id } });
  if (!(await bcrypt.compare(p.data.current, full.passwordHash))) return { error: "La contraseña actual no es correcta" };
  const updated = await db.user.update({
    where: { id: u.id },
    data: { passwordHash: await bcrypt.hash(p.data.next, 12), sessionVersion: { increment: 1 } },
  });
  await createSession(u.id, updated.sessionVersion); // invalida otras sesiones, mantiene esta
  await audit(u.id, "auth.password_change", "User", u.id);
  return { ok: true };
}
