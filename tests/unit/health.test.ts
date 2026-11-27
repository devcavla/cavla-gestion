import { describe, it, expect, vi, beforeEach } from "vitest";

const db = vi.hoisted(() => ({ $queryRaw: vi.fn() }));
const s3 = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/s3", () => ({ s3 }));

const { GET: live } = await import("@/app/api/health/route");
const { GET: ready } = await import("@/app/api/health/ready/route");

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("healthchecks", () => {
  it("/api/health responde 200 sin tocar dependencias", async () => {
    const r = live();
    expect(r.status).toBe(200);
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });
  it("/api/health/ready → 200 con DB y S3 OK", async () => {
    db.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    s3.send.mockResolvedValue({});
    const r = await ready();
    expect(r.status).toBe(200);
    expect((await r.json()).status).toBe("ok");
  });
  it("→ 503 si la DB está caída, sin filtrar el error", async () => {
    db.$queryRaw.mockRejectedValue(new Error("password authentication failed for user cavla"));
    s3.send.mockResolvedValue({});
    const r = await ready();
    expect(r.status).toBe(503);
    const body = await r.text();
    expect(body).not.toContain("password");
    expect(JSON.parse(body).database.ok).toBe(false);
  });
  it("→ 503 si S3 no responde", async () => {
    db.$queryRaw.mockResolvedValue([]);
    s3.send.mockRejectedValue(new Error("NoSuchBucket"));
    expect((await ready()).status).toBe(503);
  });
});
