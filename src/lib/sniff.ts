/** Detecta el tipo real por magic bytes (no confiar en el content-type del cliente). */
export function sniff(b: Uint8Array): string | null {
  const s = (o: number, sig: number[]) => sig.every((x, i) => b[o + i] === x);
  if (s(0, [0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  if (s(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (s(0, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (s(0, [0x52, 0x49, 0x46, 0x46]) && s(8, [0x57, 0x45, 0x42, 0x50])) return "image/webp";
  return null;
}
