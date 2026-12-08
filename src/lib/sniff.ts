const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Detecta el tipo real por magic bytes (no confiar en el content-type del cliente). */
export function sniff(b: Uint8Array): string | null {
  const s = (o: number, sig: number[]) => sig.every((x, i) => b[o + i] === x);
  if (s(0, [0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  if (s(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (s(0, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (s(0, [0x52, 0x49, 0x46, 0x46]) && s(8, [0x57, 0x45, 0x42, 0x50])) return "image/webp";
  // .docx: por dentro es un ZIP. Lo que lo distingue de cualquier otro zip es la entrada
  // word/document.xml; se rechazan los que traen macros (vbaProject.bin → .docm).
  if (s(0, [0x50, 0x4b, 0x03, 0x04]) && has(b, "word/document.xml") && !has(b, "vbaProject.bin")) return DOCX;
  return null;
}

/** Busca una cadena ASCII en el buffer: los nombres de las entradas de un ZIP van sin comprimir. */
function has(b: Uint8Array, needle: string) {
  const n = new TextEncoder().encode(needle);
  outer: for (let i = 0; i + n.length <= b.length; i++) {
    for (let j = 0; j < n.length; j++) if (b[i + j] !== n[j]) continue outer;
    return true;
  }
  return false;
}
