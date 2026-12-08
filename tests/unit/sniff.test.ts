import { describe, it, expect } from "vitest";
import { sniff } from "@/lib/sniff";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);

describe("detección de tipo de archivo por magic bytes", () => {
  it("PDF", () => expect(sniff(new TextEncoder().encode("%PDF-1.7\n..."))).toBe("application/pdf"));
  it("JPEG", () => expect(sniff(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg"));
  it("PNG", () => expect(sniff(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a))).toBe("image/png"));
  it("WEBP", () => expect(sniff(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp"));
  it("rechaza HTML aunque se llame .pdf", () => expect(sniff(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull());
  it("rechaza ejecutables", () => expect(sniff(bytes(0x4d, 0x5a))).toBeNull());
  it("rechaza SVG (puede llevar scripts)", () => expect(sniff(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull());
  it("rechaza RIFF que no es WEBP (ej. WAV)", () => expect(sniff(new TextEncoder().encode("RIFF\0\0\0\0WAVEfmt "))).toBeNull());
  it("DOCX (zip con word/document.xml)", () => expect(sniff(new TextEncoder().encode("PK\u0003\u0004....word/document.xml...."))).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
  it("rechaza un zip cualquiera", () => expect(sniff(new TextEncoder().encode("PK\u0003\u0004....fotos/playa.jpg...."))).toBeNull());
  it("rechaza DOCM (Word con macros)", () => expect(sniff(new TextEncoder().encode("PK\u0003\u0004..word/document.xml..word/vbaProject.bin.."))).toBeNull());
  it("archivo vacío", () => expect(sniff(new Uint8Array())).toBeNull());
});
