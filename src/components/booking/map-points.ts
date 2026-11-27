export const POINT_META: Record<string, { icon: string; label: string }> = {
  BANO: { icon: "🚻", label: "Baños" },
  CARTEL: { icon: "🪧", label: "Cartelería" },
  ACCESO: { icon: "🚪", label: "Acceso" },
  ESTACIONAMIENTO: { icon: "🅿️", label: "Estacionamiento" },
  AGUA: { icon: "💧", label: "Agua" },
  BASURA: { icon: "🗑️", label: "Residuos" },
  PRIMEROS_AUXILIOS: { icon: "⛑️", label: "Primeros auxilios" },
  OTRO: { icon: "📍", label: "Otro" },
};
export type MapPointView = { id: string; kind: string; label: string; x: number; y: number };
