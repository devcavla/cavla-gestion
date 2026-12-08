/**
 * Alta masiva de socios: interpreta lo que se pega desde una planilla (Excel / Google Sheets).
 * Columnas, en este orden: Apellido · Nombre · DNI · Nacimiento · Email · Teléfono
 * (las tres últimas son opcionales). Acepta separadores de tabulación, punto y coma o coma.
 */
export const BULK_COLUMNS = ["Apellido", "Nombre", "DNI", "Nacimiento (dd/mm/aaaa)", "Email", "Teléfono"];

export type ParsedRow = {
  line: number;
  lastName: string;
  firstName: string;
  dni: string;
  birthDate: Date | null;
  email: string | null;
  phone: string | null;
  error?: string;
};

const DNI = /^\d{6,9}$/;
const EMAIL = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/;

/** dd/mm/aaaa, d-m-aa o aaaa-mm-dd → fecha UTC. Devuelve undefined si no se entiende. */
function parseDate(v: string): Date | null | undefined {
  if (!v) return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
  const ar = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(v);
  let y: number, m: number, d: number;
  if (iso) [, y, m, d] = iso.map(Number) as [number, number, number, number];
  else if (ar) {
    [, d, m, y] = ar.map(Number) as [number, number, number, number];
    if (y < 100) y += y > 30 ? 1900 : 2000; // 85 → 1985, 14 → 2014
  } else return undefined;
  if (m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined; // 31/02
  if (y < 1900 || date.getTime() > Date.now()) return undefined;
  return date;
}

function split(line: string) {
  const sep = line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",";
  return line.split(sep).map((c) => c.trim().replace(/^"|"$/g, "").trim());
}

/** Una fila por línea pegada. Las filas con problemas vuelven con `error` y no se crean. */
export function parseBulk(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows: ParsedRow[] = [];
  const seen = new Map<string, number>();

  lines.forEach((raw, i) => {
    const c = split(raw);
    // Encabezado copiado de la planilla: se ignora
    if (i === 0 && /apellido|nombre|socio/i.test(c[0] ?? "") && !DNI.test((c[2] ?? "").replace(/\D/g, ""))) return;

    const row: ParsedRow = {
      line: i + 1,
      lastName: c[0] ?? "",
      firstName: c[1] ?? "",
      dni: (c[2] ?? "").replace(/\D/g, ""),
      birthDate: null,
      email: c[4] || null,
      phone: c[5] || null,
    };
    const date = parseDate(c[3] ?? "");
    if (date === undefined) row.error = `No entiendo la fecha "${c[3]}" (usá dd/mm/aaaa)`;
    else row.birthDate = date;

    if (!row.lastName || !row.firstName) row.error = "Faltan apellido y/o nombre";
    else if (!DNI.test(row.dni)) row.error = c[2] ? `DNI inválido: "${c[2]}"` : "Falta el DNI";
    else if (seen.has(row.dni)) row.error = `DNI repetido (ya está en la línea ${seen.get(row.dni)})`;
    else if (row.email && !EMAIL.test(row.email)) row.error = `Email inválido: "${row.email}"`;

    if (!row.error) seen.set(row.dni, row.line);
    rows.push(row);
  });

  return rows;
}
