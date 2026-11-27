// Presupuesto y autorización de gastos contra Postgres real. Correr: pnpm test:int
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { needsApproval, budgetExecution, remainingFor } from "@/lib/budget";

const YEAR = 2099; // año lejano: no toca datos reales
let budgetId: string;
let activityId: string;
let catEgreso: string;

beforeAll(async () => {
  const a = await db.activity.findFirstOrThrow({ where: { slug: "barlovento" } });
  activityId = a.id;
  catEgreso = (await db.cashCategory.findUniqueOrThrow({ where: { key: "mantenimiento" } })).id;
  await db.cashMovement.deleteMany({ where: { date: { gte: new Date(Date.UTC(YEAR, 0, 1)) } } });
  await db.budget.deleteMany({ where: { year: YEAR } });
  const b = await db.budget.create({
    data: { year: YEAR, activityId, status: "APROBADO", approvedAt: new Date(), approvedBy: "test", autoApproveLimit: 100000, lines: { create: [{ categoryId: catEgreso, amount: 500000 }] } },
  });
  budgetId = b.id;
});

afterAll(async () => {
  await db.cashMovement.deleteMany({ where: { date: { gte: new Date(Date.UTC(YEAR, 0, 1)) } } });
  await db.budget.deleteMany({ where: { year: YEAR } });
  await db.$disconnect();
});

const move = (amount: number, approval: "AUTOMATICA" | "PENDIENTE" | "APROBADA" | "RECHAZADA") =>
  db.cashAccount.findFirstOrThrow().then((acc) =>
    db.cashMovement.create({ data: { date: new Date(Date.UTC(YEAR, 5, 1)), direction: "EGRESO", amount, concept: "test", accountId: acc.id, categoryId: catEgreso, activityId, approval } }),
  );

describe("presupuesto y autorización de gastos", () => {
  it("por debajo del monto preaprobado el gasto pasa directo", async () => {
    expect(await needsApproval(YEAR, activityId, 99_999)).toEqual({ needs: false, limit: 100000 });
  });
  it("por encima necesita a la comisión directiva", async () => {
    expect(await needsApproval(YEAR, activityId, 100_001)).toEqual({ needs: true, limit: 100000 });
  });
  it("sin presupuesto aprobado no hay control", async () => {
    expect(await needsApproval(YEAR, null, 9_000_000)).toEqual({ needs: false, limit: null });
  });
  it("un gasto pendiente o rechazado NO consume presupuesto; uno aprobado sí", async () => {
    await move(50_000, "AUTOMATICA");
    await move(200_000, "PENDIENTE");
    await move(300_000, "RECHAZADA");
    expect((await remainingFor(YEAR, activityId, catEgreso))!.executed).toBe(50_000);
    await move(150_000, "APROBADA");
    const r = (await remainingFor(YEAR, activityId, catEgreso))!;
    expect(r.executed).toBe(200_000);
    expect(r.available).toBe(300_000);
  });
  it("la ejecución marca la partida excedida", async () => {
    await move(400_000, "APROBADA"); // total aprobado 600.000 sobre 500.000
    const { lines } = await budgetExecution(budgetId);
    const l = lines.find((x) => x.categoryId === catEgreso)!;
    expect(l.executed).toBe(600_000);
    expect(l.over).toBe(true);
    expect(l.available).toBe(-100_000);
  });
});
