import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import worker from "../src/index.js";

const ORIGIN = "https://grandslamcalendar.com";

// A real local D1 rather than a fake, because the counting happens in the SQL.
// `remoteBindings: false` matters: these tests empty the table, so they must never
// reach the live database, even if the binding is later marked `"remote": true`.
let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ CLICKS: D1Database }>>>;

beforeAll(async () => {
  proxy = await getPlatformProxy({ persist: false, remoteBindings: false });
  await proxy.env.CLICKS.prepare(readFileSync("schema.sql", "utf8")).run();
}, 30_000);

afterAll(() => proxy.dispose());

beforeEach(async () => {
  await proxy.env.CLICKS.prepare("DELETE FROM clicks").run();
});

afterEach(() => {
  vi.useRealTimers();
});

const send = (path: string, method = "GET", { origin = ORIGIN, token = "secret" as string | null } = {}) =>
  worker.fetch(
    new Request(`${origin}${path}`, { method }),
    { SLAMS: { get: async () => null }, PUBLIC_ORIGIN: ORIGIN, REFRESH_TOKEN: token ?? undefined, CLICKS: proxy.env.CLICKS } as never,
    {} as ExecutionContext,
  );
const totals = async () => (await send("/admin/clicks?key=secret")).json();
const on = (day: string) => vi.setSystemTime(new Date(`${day}T12:00:00Z`));

describe("click counting", () => {
  it("counts each subscribe button separately, by day", async () => {
    on("2027-01-17");
    for (const button of ["apple", "apple", "google", "outlook", "copy"]) {
      expect((await send(`/click/${button}`, "POST")).status).toBe(204);
    }
    on("2027-01-18");
    await send("/click/apple", "POST");

    expect(await totals()).toEqual({
      "2027-01-17": { apple: 2, google: 1, outlook: 1, copy: 1 },
      "2027-01-18": { apple: 1 },
    });
  });

  it("loses nothing when clicks land together", async () => {
    on("2027-01-17");
    await Promise.all(Array.from({ length: 25 }, () => send("/click/google", "POST")));

    expect(await totals()).toEqual({ "2027-01-17": { google: 25 } });
  });

  it("leaves out clicks on preview links, which share the live database", async () => {
    const preview = "https://some-branch-tennis-slams-ics.example.workers.dev";

    expect((await send("/click/apple", "POST", { origin: preview })).status).toBe(204);
    expect(await totals()).toEqual({});
  });

  it("rejects a button it does not know, so junk cannot fill the table", async () => {
    expect((await send("/click/nonsense", "POST")).status).toBe(404);
    expect(await totals()).toEqual({});
  });

  it("does not count a GET, which is what a crawler or link preview sends", async () => {
    expect((await send("/click/apple")).status).toBe(404);
    expect(await totals()).toEqual({});
  });

  it("keeps the totals behind the admin token", async () => {
    expect((await send("/admin/clicks")).status).toBe(403);
    expect((await send("/admin/clicks?key=wrong")).status).toBe(403);
  });

  it("refuses the totals when no token is configured", async () => {
    for (const path of ["/admin/clicks", "/admin/clicks?key=undefined"]) {
      expect((await send(path, "GET", { token: null })).status).toBe(403);
    }
  });
});
