"use client";
import { useActionState } from "react";
import Script from "next/script";
import { loginAction } from "@/server/auth-actions";

type Grecaptcha = { ready: (cb: () => void) => void; execute: (key: string, o: { action: string }) => Promise<string> };

/** Token de reCAPTCHA v3. Si el script no cargó, devuelve vacío y decide el servidor. */
async function captchaToken(siteKey: string) {
  const g = (window as unknown as { grecaptcha?: Grecaptcha }).grecaptcha;
  if (!g) return "";
  try {
    await new Promise<void>((res) => g.ready(res));
    return await g.execute(siteKey, { action: "login" });
  } catch {
    return "";
  }
}

export function LoginForm({ next, siteKey }: { next?: string; siteKey?: string }) {
  const [state, action, pending] = useActionState(
    async (prev: { error?: string } | undefined, fd: FormData) => {
      if (siteKey) fd.set("captcha", await captchaToken(siteKey));
      return loginAction(prev, fd);
    },
    undefined,
  );
  return (
    <form action={action} className="space-y-4">
      {siteKey && <Script src={`https://www.google.com/recaptcha/api.js?render=${siteKey}`} strategy="afterInteractive" />}
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="username" required maxLength={500} />
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} />
      </div>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{pending ? "Ingresando…" : "Ingresar"}</button>
      {siteKey && (
        <p className="text-[11px] text-muted text-center">
          Protegido por reCAPTCHA · <a className="link" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Privacidad</a>
          {" · "}
          <a className="link" href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer">Términos</a>
        </p>
      )}
    </form>
  );
}
