"use client";
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card border-danger/40">
      <h2 className="h2 text-danger">No se pudo completar la operación</h2>
      <p className="text-sm mt-2">{error.message.length < 200 ? error.message : "Error inesperado"}</p>
      <button className="btn btn-ghost mt-4" onClick={reset}>Reintentar</button>
    </div>
  );
}
