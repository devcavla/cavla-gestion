import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { createHash } from "crypto";
import QRCode from "qrcode";

/**
 * Credencial digital del socio: un QR que lleva a una página del club donde se ve
 * si la credencial está vigente. El texto del QR va firmado, así no se puede
 * fabricar uno a mano ni cambiarle el número de socio.
 */

/** Clave propia de las credenciales, derivada del secreto de sesión: si rota la sesión, no caen las credenciales. */
function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET ausente o demasiado corto (min 32)");
  return new Uint8Array(createHash("sha256").update(`${s}|credencial`).digest());
}

const TTL = "365d";

export async function credentialToken(memberId: string) {
  return new SignJWT({ p: "credencial" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(memberId)
    .setIssuedAt()
    .setExpirationTime(TTL)
    .sign(key());
}

/** Devuelve el id del socio, o null si el código es inválido, ajeno o venció. */
export async function readCredentialToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, key());
    return payload.p === "credencial" && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

/** QR en SVG, listo para incrustar en la página (no se genera en ningún servicio externo). */
export async function qrSvg(text: string) {
  return QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 0, width: 220 });
}
