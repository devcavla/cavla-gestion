export function LocationCard({ name, lat, lng, address }: { name: string; lat: number | null; lng: number | null; address: string | null }) {
  if (lat == null || lng == null) return null;
  const q = `${lat},${lng}`;
  return (
    <div className="card flex flex-wrap items-center gap-3 text-sm">
      <div className="flex-1 min-w-48">
        <div className="font-medium">📍 {name}</div>
        <div className="text-muted">{address}</div>
        <div className="text-xs text-muted font-mono">GPS {lat.toFixed(5)}, {lng.toFixed(5)}</div>
      </div>
      <a className="btn btn-sm" href={`https://www.google.com/maps/dir/?api=1&destination=${q}`} target="_blank" rel="noopener noreferrer">Cómo llegar</a>
      <a className="btn btn-ghost btn-sm" href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noopener noreferrer">Ver en Google Maps</a>
    </div>
  );
}
