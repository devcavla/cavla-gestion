import "server-only";

/**
 * reCAPTCHA v3 de Google en el login.
 * Si no hay claves configuradas, el captcha queda apagado y el login funciona igual
 * (así no hace falta conectarse a Google para desarrollar ni para correr los tests).
 * Al verificar sólo se le manda a Google el token y la clave secreta: ni el email,
 * ni la IP, ni ningún dato de la persona.
 */
const secret = () => process.env.RECAPTCHA_SECRET?.trim() || null;
export const captchaEnabled = () => !!secret();

export type CaptchaResult = { ok: boolean; score?: number; reason?: string };

export async function verifyCaptcha(token: string | null, action = "login"): Promise<CaptchaResult> {
  const s = secret();
  if (!s) return { ok: true, reason: "apagado" };
  if (!token) return { ok: false, reason: "sin token" };

  try {
    const r = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: s, response: token }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const d = (await r.json()) as { success?: boolean; score?: number; action?: string; "error-codes"?: string[] };
    if (!d.success) return { ok: false, reason: (d["error-codes"] ?? ["rechazado"]).join(",") };
    if (d.action && d.action !== action) return { ok: false, reason: `acción ${d.action}` };
    const min = Number(process.env.RECAPTCHA_MIN_SCORE ?? 0.5);
    if (typeof d.score === "number" && d.score < min) return { ok: false, score: d.score, reason: "puntaje bajo" };
    return { ok: true, score: d.score };
  } catch {
    // Si Google no contesta, no dejamos a la gente afuera del sistema: el bloqueo por
    // intentos fallidos sigue protegiendo el login. Queda registrado en la auditoría.
    console.warn("reCAPTCHA no respondió: se deja pasar el intento de login");
    return { ok: true, reason: "sin respuesta de google" };
  }
}
