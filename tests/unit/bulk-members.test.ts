import { describe, it, expect } from "vitest";
import { parseBulk } from "@/lib/bulk-members";

const tab = (...rows: string[]) => rows.join("\n");

describe("alta masiva: lectura de la planilla pegada", () => {
  it("lee una fila completa pegada desde Excel (tabulaciones)", () => {
    const [r] = parseBulk("Pérez\tJuana\t52176985\t14/03/2016\tmama@mail.com\t2944 55-1234");
    expect(r.error).toBeUndefined();
    expect(r).toMatchObject({ lastName: "Pérez", firstName: "Juana", dni: "52176985", email: "mama@mail.com", phone: "2944 55-1234" });
    expect(r.birthDate?.toISOString()).toBe("2016-03-14T00:00:00.000Z");
  });

  it("acepta punto y coma y coma como separadores", () => {
    expect(parseBulk("Gómez;Tomás;51840222")[0]).toMatchObject({ lastName: "Gómez", firstName: "Tomás", dni: "51840222" });
    expect(parseBulk("Gómez,Tomás,51840222")[0]).toMatchObject({ lastName: "Gómez", firstName: "Tomás", dni: "51840222" });
  });

  it("ignora el encabezado de la planilla", () => {
    const rows = parseBulk(tab("Apellido\tNombre\tDNI", "Pérez\tJuana\t52176985"));
    expect(rows).toHaveLength(1);
    expect(rows[0].firstName).toBe("Juana");
  });

  it("las tres últimas columnas son opcionales", () => {
    const [r] = parseBulk("Pérez\tJuana\t52176985");
    expect(r.error).toBeUndefined();
    expect(r.birthDate).toBeNull();
    expect(r.email).toBeNull();
  });

  it("limpia puntos del DNI", () => expect(parseBulk("Pérez\tJuana\t52.176.985")[0].dni).toBe("52176985"));

  it("acepta aaaa-mm-dd y años de dos cifras", () => {
    expect(parseBulk("A\tB\t52176985\t2016-03-14")[0].birthDate?.toISOString()).toBe("2016-03-14T00:00:00.000Z");
    expect(parseBulk("A\tB\t52176985\t14/03/16")[0].birthDate?.getUTCFullYear()).toBe(2016);
    expect(parseBulk("A\tB\t20123456\t5/8/85")[0].birthDate?.getUTCFullYear()).toBe(1985);
  });

  it("marca la fila sin cargarla: falta el nombre", () => expect(parseBulk("Pérez\t\t52176985")[0].error).toMatch(/nombre/i));
  it("marca la fila sin cargarla: DNI inválido", () => expect(parseBulk("Pérez\tJuana\t123")[0].error).toMatch(/DNI/));
  it("marca la fila sin cargarla: fecha imposible", () => expect(parseBulk("Pérez\tJuana\t52176985\t31/02/2016")[0].error).toMatch(/fecha/i));
  it("marca la fila sin cargarla: fecha futura", () => expect(parseBulk("Pérez\tJuana\t52176985\t01/01/2099")[0].error).toMatch(/fecha/i));
  it("marca la fila sin cargarla: email inválido", () => expect(parseBulk("Pérez\tJuana\t52176985\t\tno-es-mail")[0].error).toMatch(/Email/i));

  it("detecta el mismo DNI repetido en la lista", () => {
    const rows = parseBulk(tab("Pérez\tJuana\t52176985", "Pérez\tJuana\t52176985"));
    expect(rows[0].error).toBeUndefined();
    expect(rows[1].error).toMatch(/repetido/i);
  });

  it("ignora líneas vacías y espacios de más", () => {
    const rows = parseBulk(tab("  Pérez \t Juana \t 52176985 ", "", "   ", "Gómez\tTomás\t51840222"));
    expect(rows).toHaveLength(2);
    expect(rows[0].lastName).toBe("Pérez");
  });

  it("texto vacío: ninguna fila", () => expect(parseBulk("\n  \n")).toHaveLength(0));
});
