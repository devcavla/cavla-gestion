/* eslint-disable @next/next/no-img-element -- imágenes servidas por URL firmada */
export function RampMap({ mapUrl, generalUrl, x, y }: { mapUrl: string | null; generalUrl: string | null; x: number | null; y: number | null }) {
  if (!mapUrl && !generalUrl) return null;
  return (
    <div className="grid md:grid-cols-2 gap-3">
      {generalUrl && (
        <figure className="card p-2"><img src={generalUrl} alt="Vista general del Náutico" className="w-full rounded-lg" /><figcaption className="text-xs text-muted mt-1 px-1">Sede Náutica: muelles y acceso</figcaption></figure>
      )}
      {mapUrl && (
        <figure className="card p-2">
          <div className="relative">
            <img src={mapUrl} alt="Detalle de la rampa" className="w-full rounded-lg" />
            {x != null && y != null && (
              <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent text-white text-xs font-bold px-2 py-1 shadow-lg border-2 border-white" style={{ left: `${x}%`, top: `${y}%` }}>RAMPA</span>
            )}
          </div>
          <figcaption className="text-xs text-muted mt-1 px-1">Ubicación de la rampa de botado/varado</figcaption>
        </figure>
      )}
    </div>
  );
}
