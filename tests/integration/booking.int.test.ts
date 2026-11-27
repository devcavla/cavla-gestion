// Integración contra Postgres real (requiere `pnpm infra:up` + migraciones). Correr: pnpm test:int
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { createBooking, createParcelBooking, createRampRequest, occupancy } from "@/lib/booking/engine";
import { addDays } from "@/lib/dates";

const TEST_DAY = new Date("2031-03-12T00:00:00Z"); // fecha lejana: no interfiere con datos reales
const guests = (n: number, base: number) => Array.from({ length: n }, (_, i) => ({ fullName: `Test ${base + i}`, dni: String(90000000 + base + i), isMinor: false, affiliation: "NINGUNA" as const }));
const input = (n: number, base: number) => ({ facilitySlug: "dormilon", checkIn: TEST_DAY, nights: 1, guests: guests(n, base), contactName: "Test", contactPhone: "1", acceptRules: true });
const ctx = { channel: "BACKOFFICE" as const, staffOverride: true };

async function cleanup() {
  await db.booking.deleteMany({ where: { checkIn: { gte: TEST_DAY, lt: addDays(TEST_DAY, 2) } } });
}

describe("motor de reservas (DB real)", () => {
  beforeAll(cleanup);
  afterAll(async () => { await cleanup(); await db.$disconnect(); });

  it("10 reservas concurrentes de 3 personas para 15 lugares: entran exactamente 5 (sin sobreventa)", async () => {
    const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => createBooking(input(3, i * 10), ctx)));
    const ok = results.filter((r) => r.status === "fulfilled").length;
    expect(ok).toBe(5);
    const f = await db.facility.findUniqueOrThrow({ where: { slug: "dormilon" } });
    const occ = await occupancy(f.id, TEST_DAY, addDays(TEST_DAY, 1));
    expect(occ.get("2031-03-12")).toBe(15);
  });

  it("la misma persona (DNI) no puede estar en dos reservas la misma noche", async () => {
    await cleanup();
    await createBooking(input(2, 500), ctx);
    await expect(createBooking(input(1, 500), ctx)).rejects.toThrow(/ya figura/);
  });

  it("precio: socio activo detectado por DNI paga tarifa socio", async () => {
    await cleanup();
    const m = await db.member.findFirst({ where: { status: "ACTIVO" } });
    if (!m) return;
    const { booking } = await createBooking({ ...input(1, 700), guests: [{ fullName: "Socio", dni: m.dni, isMinor: false, affiliation: "NINGUNA" }] }, ctx);
    const rate = await db.rate.findFirstOrThrow({ where: { facility: { slug: "dormilon" }, category: "SOCIO", validTo: null } });
    expect(Number(booking.total)).toBe(Number(rate.amount));
  });

  it("Barlovento: la parcela es por día completo, una sola por día", async () => {
    const unit = await db.unit.findFirstOrThrow({ where: { facility: { slug: "barlovento" }, number: 13 } });
    const p = { unitId: unit.id, day: TEST_DAY, contactName: "Test", people: 4, useGrill: true };
    const r = await Promise.allSettled([createParcelBooking({ ...p }, ctx), createParcelBooking({ ...p }, ctx)]);
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(1);
    const ok = r.find((x) => x.status === "fulfilled") as PromiseFulfilledResult<{ startTime: string | null }>;
    expect(ok.value.startTime).toBeNull(); // sin horario: ocupa todo el día
    // Aunque manden horario desde el cliente, la parcela ya está tomada ese día
    await expect(createParcelBooking({ ...p, startTime: "19:00", endTime: "22:00" }, ctx)).rejects.toThrow(/ya está asignada/);
    // Otro día sí
    await expect(createParcelBooking({ ...p, day: addDays(TEST_DAY, 1) }, ctx)).resolves.toBeTruthy();
  });

  it("Rampa: dos solicitudes concurrentes para el mismo turno → sólo una lo retiene", async () => {
    const req = (dniX: string) => createRampRequest({
      day: TEST_DAY, startTime: "10:00", contactName: "Test", contactPhone: "1", contactDni: dniX, acceptRules: true,
      details: { operation: "BOTADO", boatName: "Test", registration: "R1", length: "6", beam: "2", vehicle: "AUTO", people: 2 },
    }, ctx);
    const r = await Promise.allSettled([req("91111111"), req("92222222")]);
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(1);
  });

  it("Cancha de vóley: varios turnos el mismo día sin superponerse, cobra por hora", async () => {
    const court = await db.unit.findFirstOrThrow({ where: { facility: { slug: "barlovento" }, kind: "COURT" } });
    const p = { unitId: court.id, day: TEST_DAY, contactName: "Test", people: 8, useGrill: true };
    const a = await createParcelBooking({ ...p, startTime: "10:00", endTime: "12:00" }, ctx);
    await expect(createParcelBooking({ ...p, startTime: "11:00", endTime: "13:00" }, ctx)).rejects.toThrow(/reservada/);
    await expect(createParcelBooking({ ...p, startTime: "12:00", endTime: "13:30" }, ctx)).resolves.toBeTruthy();
    await expect(createParcelBooking({ ...p }, ctx)).rejects.toThrow(/horario/); // sin horario no se puede
    const rate = await db.rate.findFirstOrThrow({ where: { facility: { slug: "barlovento" }, concept: "COURT_PER_HOUR", category: "NO_SOCIO", validTo: null } });
    expect(Number(a.total)).toBe(Number(rate.amount) * 2);
    expect(a.useGrill).toBe(false); // la cancha no tiene parrilla
  });
});
