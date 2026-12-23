import { describe, expect, it } from "vitest";
import { ClickCounter } from "../src/clicks.js";
import worker from "../src/index.js";

const ORIGIN = "https://grandslamcalendar.com";

/** Just the storage surface ClickCounter uses, backed by a Map. */
function makeCounter(): ClickCounter {
  const store = new Map<string, unknown>();
  const storage = {
    get: async (key: string) => store.get(key),
    put: async (key: string, value: unknown) => {
      store.set(key, value);
    },
    list: async () => new Map([...store].sort(([a], [b]) => a.localeCompare(b))),
  };
  return new ClickCounter({ storage } as unknown as DurableObjectState);
}

function makeEnv(counter = makeCounter()) {
  return {
    SLAMS: { get: async () => null, put: async () => {} } as unknown as KVNamespace,
    PUBLIC_ORIGIN: ORIGIN,
    REFRESH_TOKEN: "secret",
    CLICKS: {
      idFromName: (name: string) => name,
      get: () => ({
        fetch: (url: string, init?: RequestInit) => counter.fetch(new Request(url, init)),
      }),
    } as unknown as DurableObjectNamespace,
  };
}

const send = (env: ReturnType<typeof makeEnv>, path: string, method = "GET") =>
  worker.fetch(new Request(`${ORIGIN}${path}`, { method }), env, {} as ExecutionContext);

const today = () => new Date().toISOString().slice(0, 10);

describe("click counting", () => {
  it("counts each subscribe button separately, by day", async () => {
    const env = makeEnv();

    for (const button of ["apple", "apple", "google", "outlook", "copy"]) {
      expect((await send(env, `/click/${button}`, "POST")).status).toBe(204);
    }

    const res = await send(env, "/admin/clicks?key=secret");
    expect(await res.json()).toEqual({
      [today()]: { apple: 2, google: 1, outlook: 1, copy: 1 },
    });
  });

  it("rejects a button it does not know, so junk cannot fill the store", async () => {
    const env = makeEnv();

    expect((await send(env, "/click/nonsense", "POST")).status).toBe(404);
    expect(await (await send(env, "/admin/clicks?key=secret")).json()).toEqual({});
  });

  it("does not count a GET, which is what a crawler or link preview sends", async () => {
    const env = makeEnv();

    expect((await send(env, "/click/apple")).status).toBe(404);
    expect(await (await send(env, "/admin/clicks?key=secret")).json()).toEqual({});
  });

  it("keeps the totals behind the admin token", async () => {
    expect((await send(makeEnv(), "/admin/clicks")).status).toBe(403);
    expect((await send(makeEnv(), "/admin/clicks?key=wrong")).status).toBe(403);
  });

  it("refuses the totals when no token is configured", async () => {
    const env = { ...makeEnv(), REFRESH_TOKEN: undefined } as unknown as ReturnType<typeof makeEnv>;

    expect((await send(env, "/admin/clicks?key=undefined")).status).toBe(403);
  });
});
