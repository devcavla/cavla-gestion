import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import { run, UserError } from "@/lib/action";
import { redirect } from "next/navigation";

describe("run(): manejo de errores de server actions", () => {
  it("ok con mensaje por defecto", async () => expect(await run(async () => {})).toEqual({ ok: "Guardado" }));
  it("UserError se muestra tal cual", async () => expect(await run(async () => { throw new UserError("Grupo completo"); })).toEqual({ error: "Grupo completo" }));
  it("No autorizado → mensaje amigable", async () => expect((await run(async () => { throw new Error("No autorizado"); }))?.error).toMatch(/permiso/));
  it("errores de validación zod", async () => {
    const r = await run(async () => { z.object({ dni: z.string().min(6) }).parse({ dni: "1" }); });
    expect(r?.error).toContain("dni");
  });
  it("único duplicado (Prisma P2002)", async () => {
    const r = await run(async () => { throw Object.assign(new Error("x"), { code: "P2002" }); });
    expect(r?.error).toMatch(/Ya existe/);
  });
  it("errores internos NO filtran detalles", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await run(async () => { throw new Error('relation "secret_table" password=xyz'); });
    expect(r).toEqual({ error: "Error inesperado" });
  });
  it("deja pasar redirect()", async () => {
    await expect(run(async () => redirect("/x"))).rejects.toThrow();
  });
});
