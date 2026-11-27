import Link from "next/link";
import { requireMember } from "@/lib/member-session";
import { barloventoData } from "@/lib/booking/barlovento";
import { ParcelAssign } from "@/components/booking/parcel-assign";
import { assignParcel } from "@/server/bookings";
import { LocationCard } from "@/components/booking/location-card";

export default async function MemberBarlovento({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const { m } = await requireMember();
  if (m.status !== "ACTIVO") return <p className="card">Tu ficha figura como <b>{m.status}</b>. Consultá en secretaría.</p>;
  // Privacidad: el socio no ve quién ocupa las otras parcelas
  const data = await barloventoData((await searchParams).fecha, { showNames: false });
  if (!data) return null;
  return (
    <div className="space-y-5">
      <Link href="/socios/reservas" className="link text-sm">← Mis reservas</Link>
      <h1 className="h1">Barlovento · elegí tu parcela</h1>
      {data.facility.description && <p className="card text-sm">{data.facility.description}</p>}
      <LocationCard name={data.facility.name} lat={data.facility.lat} lng={data.facility.lng} address={data.facility.address} />
      <ParcelAssign units={data.units} mapUrl={data.mapUrl} date={data.day.toISOString().slice(0, 10)} staff={false} action={assignParcel} basePath="/socios/barlovento" rates={data.rates} points={data.points} />
    </div>
  );
}
