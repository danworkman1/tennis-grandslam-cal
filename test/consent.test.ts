import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index.js";
import { renderBlogIndex } from "../src/blog.js";
import { renderHomePage } from "../src/home.js";
import { openPage } from "./browser.js";

const ORIGIN = "https://grandslamcalendar.com";
const DAY = 86_400_000;

type Page = ReturnType<typeof openPage>;

const visit = (
  saved?: { choice: string; at: number },
  url = `${ORIGIN}/`,
  cookies: string[] = [],
): Page => {
  const html = renderHomePage(ORIGIN);
  // Anything left from an earlier visit has to exist before the page's scripts run.
  const seed = [
    ...(saved ? [`localStorage.setItem("analytics-consent", '${JSON.stringify(saved)}');`] : []),
    ...cookies.map((cookie) => `document.cookie = "${cookie}";`),
  ].join("");
  return openPage(html.replace("<head>", `<head><script>${seed}</script>`), url);
};

const GA_COOKIES = [
  "_ga=GA1.1.1; path=/; domain=grandslamcalendar.com",
  "_ga_715P6L1NGX=GS2.1; path=/; domain=grandslamcalendar.com",
];
const googleDisabled = ({ window }: Page) =>
  (window as unknown as Record<string, unknown>)["ga-disable-G-715P6L1NGX"];

const googleLoaded = ({ document }: Page) =>
  document.querySelectorAll('script[src*="googletagmanager.com"]').length;
const banner = ({ document }: Page) =>
  document.querySelector(".consent") as unknown as { hidden: boolean };
const press = ({ document }: Page, selector: string) =>
  (document.querySelector(selector) as unknown as { click(): void }).click();
const savedChoice = ({ window }: Page) =>
  JSON.parse(window.localStorage.getItem("analytics-consent") ?? "null")?.choice;

afterEach(() => {
  vi.useRealTimers();
});

describe("analytics consent", () => {
  it("asks on a first visit and loads nothing from Google while it waits", () => {
    const page = visit();

    expect(banner(page).hidden).toBe(false);
    expect(googleLoaded(page)).toBe(0);
    expect(page.document.cookie).toBe("");
  });

  it("loads Google Analytics once accepted, and remembers", () => {
    const page = visit();
    press(page, '[data-consent="granted"]');

    expect(googleLoaded(page)).toBe(1);
    expect(banner(page).hidden).toBe(true);
    expect(savedChoice(page)).toBe("granted");
  });

  it("loads nothing once rejected, and remembers", () => {
    const page = visit();
    press(page, '[data-consent="denied"]');

    expect(googleLoaded(page)).toBe(0);
    expect(banner(page).hidden).toBe(true);
    expect(savedChoice(page)).toBe("denied");
  });

  it("does not ask again on a return visit", () => {
    const accepted = visit({ choice: "granted", at: Date.now() - 30 * DAY });
    expect(banner(accepted).hidden).toBe(true);
    expect(googleLoaded(accepted)).toBe(1);

    const rejected = visit({ choice: "denied", at: Date.now() - 30 * DAY });
    expect(banner(rejected).hidden).toBe(true);
    expect(googleLoaded(rejected)).toBe(0);
  });

  it("asks again after six months", () => {
    const page = visit({ choice: "granted", at: Date.now() - 190 * DAY });

    expect(banner(page).hidden).toBe(false);
    expect(googleLoaded(page)).toBe(0);
  });

  it("lets someone change their mind, and clears Google's cookies when they do", () => {
    const page = visit({ choice: "granted", at: Date.now() });
    for (const cookie of GA_COOKIES) page.document.cookie = cookie;
    page.document.cookie = "unrelated=1; path=/";

    press(page, "[data-consent-open]");
    expect(banner(page).hidden).toBe(false);

    press(page, '[data-consent="denied"]');
    expect(savedChoice(page)).toBe("denied");
    expect(page.document.cookie).toBe("unrelated=1");
  });

  it.each(["storage", "pageshow"])(
    "stops analytics already running here when it was rejected elsewhere (%s)",
    (event) => {
      // "storage" is another tab rejecting. "pageshow" is Back restoring this page after a reject.
      const page = visit({ choice: "granted", at: Date.now() });
      for (const cookie of GA_COOKIES) page.document.cookie = cookie;
      expect(googleDisabled(page)).toBe(false);

      page.window.localStorage.setItem(
        "analytics-consent",
        JSON.stringify({ choice: "denied", at: Date.now() }),
      );
      page.window.dispatchEvent(new page.window.Event(event));

      expect(googleDisabled(page)).toBe(true);
      expect(page.document.cookie).toBe("");
    },
  );

  it("clears Google's cookies from before the prompt existed, unless accepted", () => {
    const now = Date.now();

    expect(visit(undefined, undefined, GA_COOKIES).document.cookie).toBe("");
    expect(visit({ choice: "denied", at: now }, undefined, GA_COOKIES).document.cookie).toBe("");
    expect(visit({ choice: "granted", at: now }, undefined, GA_COOKIES).document.cookie).toContain("_ga=");
  });

  it("keeps the advertising features off, as the privacy page says", () => {
    const page = visit({ choice: "granted", at: Date.now() });
    const calls = (page.window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer;
    const config = calls.map((call) => Array.from(call)).find(([command]) => command === "config");

    expect(config?.[2]).toEqual({
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
  });

  it("makes rejecting exactly as easy as accepting", () => {
    const { document } = visit();
    const accept = document.querySelector('[data-consent="granted"]');
    const reject = document.querySelector('[data-consent="denied"]');

    expect(reject?.tagName).toBe("BUTTON");
    expect(reject?.className).toBe(accept?.className);
    expect(reject?.parentElement).toBe(accept?.parentElement);
  });

  it("stays out of the way on hosts where analytics never runs", () => {
    const page = visit(undefined, "http://localhost:8787/");

    expect(banner(page).hidden).toBe(true);
    expect(googleLoaded(page)).toBe(0);
  });

  it("does not promise no tracking on a page that offers analytics", () => {
    expect(visit().document.body.textContent).not.toMatch(/no tracking/i);
  });

  it("covers every page, not only the homepage", () => {
    const page = openPage(renderBlogIndex(ORIGIN), `${ORIGIN}/blog`);

    expect(banner(page).hidden).toBe(false);
    expect(googleLoaded(page)).toBe(0);
  });
});

describe("the privacy page", () => {
  const env = { SLAMS: { get: async () => null }, PUBLIC_ORIGIN: ORIGIN };
  const get = (path: string) =>
    worker.fetch(new Request(`${ORIGIN}${path}`), env as never, {} as ExecutionContext);

  it("names everyone who handles visitor data and what they set", async () => {
    const res = await get("/privacy");
    const text = openPage(await res.text(), `${ORIGIN}/privacy`).document.body.textContent;

    expect(res.status).toBe(200);
    for (const term of ["Google Analytics", "_ga", "Cloudflare", "request logs", "Cookie settings"]) {
      expect(text).toContain(term);
    }
  });

  it("is linked from the banner and the footer", () => {
    const { document } = visit();

    expect(document.querySelector('.consent a[href="/privacy"]')).not.toBeNull();
    expect(document.querySelector('.footer a[href="/privacy"]')).not.toBeNull();
  });
});
