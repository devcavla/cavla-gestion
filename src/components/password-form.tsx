"use client";
import { useActionState } from "react";
import { changePasswordAction } from "@/server/auth-actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="card max-w-md space-y-3">
      <h2 className="h2">Cambiar contraseña</h2>
      <input className="input" type="password" name="current" placeholder="Contraseña actual" autoComplete="current-password" required maxLength={200} />
      <input className="input" type="password" name="next" placeholder="Nueva (mín. 10 caracteres)" autoComplete="new-password" minLength={10} required maxLength={200} />
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      {state?.ok && <p className="text-sm text-ok">Contraseña actualizada. Se cerraron las otras sesiones.</p>}
      <button className="btn" disabled={pending}>Actualizar</button>
    </form>
  );
}
