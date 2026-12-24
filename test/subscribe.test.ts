import { describe, expect, it } from "vitest";
import { CLICK_BUTTONS } from "../src/clicks.js";
import { findPost, renderBlogPost } from "../src/blog.js";
import { renderHomePage } from "../src/home.js";
import { subscribeLinks } from "../src/subscribe.js";
import { openPage, settle } from "./browser.js";

const ORIGIN = "https://grandslamcalendar.com";
const FEED = `${ORIGIN}/slams.ics`;

const guide = findPost("add-tennis-grand-slams-to-your-calendar")!;

describe("subscribeLinks", () => {
  const links = subscribeLinks(FEED);

  it("opens Apple Calendar with the webcal scheme", () => {
    expect(links.apple).toBe("webcal://grandslamcalendar.com/slams.ics");
  });

  it("hands Google Calendar the webcal address, which its cid parameter needs", () => {
    const url = new URL(links.google);

    expect(url.host).toBe("calendar.google.com");
    expect(url.searchParams.get("cid")).toMatch(
      /^webcal:\/\/grandslamcalendar\.com\/slams\.ics\?g=[0-9a-f]{8}$/,
    );
  });

  it("gives every Google link its own address, so nobody is sent to a stranger's private copy", () => {
    const addresses = Array.from({ length: 20 }, () => subscribeLinks(FEED).google);

    expect(new Set(addresses).size).toBe(20);
  });

  it("hands Outlook.com the https address and a calendar name", () => {
    const url = new URL(links.outlook);

    expect(url.host).toBe("outlook.live.com");
    expect(url.searchParams.get("url")).toBe(FEED);
    expect(url.searchParams.get("name")).toBe("Tennis Grand Slams");
  });
});

describe.each([
  ["the homepage", () => renderHomePage(ORIGIN)],
  ["the setup guide", () => renderBlogPost(ORIGIN, guide)],
])("subscribe options on %s", (_label, render) => {
  it.each(["apple", "google", "outlook"] as const)("links the %s button to its app", (app) => {
    const { document } = openPage(render());
    const button = document.querySelector(`a[data-click="${app}"]`);

    const withoutCode = (href?: string | null) => href?.replace(/g%3D[0-9a-f]{8}/, "g%3D");
    expect(withoutCode(button?.getAttribute("href"))).toBe(withoutCode(subscribeLinks(FEED)[app]));
  });

  it("keeps the site open: web calendars get a new tab, Apple hands over to its app", () => {
    const { document } = openPage(render());
    const target = (app: string) =>
      document.querySelector(`a[data-click="${app}"]`)?.getAttribute("target");

    expect(target("google")).toBe("_blank");
    expect(target("outlook")).toBe("_blank");
    expect(target("apple")).toBeNull();
  });

  it("copies the feed URL from every copy button, and says so", async () => {
    const { document, copied } = openPage(render());
    const buttons = [...document.querySelectorAll("button[data-click='copy']")];

    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      copied.length = 0;
      (button as unknown as { click(): void }).click();
      await settle();

      expect(copied).toEqual([FEED]);
      expect(button.textContent).toContain("Copied");
      expect(
        button.closest("[data-copy-scope]")?.querySelector(".copy-status")?.textContent,
      ).toContain("copied");
    }
  });

  it("reports every kind of click to the counter, under a name it accepts", async () => {
    const { document, beacons } = openPage(render());

    for (const name of CLICK_BUTTONS) {
      const button = document.querySelector(`[data-click="${name}"]`);
      button?.addEventListener("click", (event) => event.preventDefault());
      (button as unknown as { click(): void }).click();
    }
    await settle();

    expect(beacons).toEqual(CLICK_BUTTONS.map((name) => `/click/${name}`));
  });

  it("warns that Google only takes subscriptions on a computer", () => {
    expect(openPage(render()).document.body.textContent).toMatch(/Google[^.]*computer/);
  });
});

describe("the homepage copy button", () => {
  it("hands over the manual setup URL, every time, when the clipboard is blocked", async () => {
    const { window, document } = openPage(renderHomePage(ORIGIN));
    Object.defineProperty(window.navigator, "clipboard", {
      value: { writeText: async () => Promise.reject(new Error("denied")) },
    });

    const field = document.querySelector("#subscribe .feed-url") as unknown as {
      blur(): void;
      selectionEnd: number;
    };
    const status = document.querySelector("#subscribe .copy-status")!;

    for (let press = 0; press < 2; press++) {
      field.blur();
      status.textContent = "";
      (document.querySelector(".hero button[data-click='copy']") as unknown as { click(): void }).click();
      await settle();

      expect(document.activeElement).toBe(field);
      expect(field.selectionEnd).toBe(FEED.length);
      expect(status.textContent).toContain("Copy was blocked");
    }
  });
});
