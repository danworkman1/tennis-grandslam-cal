import { describe, expect, it } from "vitest";
import worker from "../src/index.js";
import type { Env } from "../src/refresh.js";
import { SEED, type SlamEvent } from "../src/seed.js";
import { openPage } from "./browser.js";
import { POSTS, findPost, renderBlogIndex, renderBlogPost, sortedPosts } from "../src/blog.js";

const ORIGIN = "https://grandslamcalendar.com";
const post = POSTS[0]!;

const textOf = (slug: string, now: string, events: SlamEvent[] = SEED) =>
  openPage(renderBlogPost(ORIGIN, findPost(slug)!, events, new Date(`${now}T00:00:00Z`)))
    .document.querySelector("main")!
    .textContent.replace(/\s+/g, " ");

function makeEnv(kv: Record<string, string> = {}): Env {
  const store = new Map(Object.entries(kv));
  const SLAMS = {
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
  } as unknown as KVNamespace;
  return { SLAMS, PUBLIC_ORIGIN: ORIGIN };
}

const fetchPath = (path: string, kv?: Record<string, string>) =>
  worker.fetch(new Request(`${ORIGIN}${path}`), makeEnv(kv), {} as ExecutionContext);

describe("post registry", () => {
  it("finds a post by slug and misses cleanly", () => {
    expect(findPost(post.slug)).toBe(post);
    expect(findPost("nope")).toBeUndefined();
  });

  it("sorts newest first", () => {
    const dates = sortedPosts().map((p) => p.published);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});

describe("renderBlogPost", () => {
  const html = renderBlogPost(ORIGIN, post);

  it("canonicalises to its own URL, not the homepage", () => {
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/blog/${post.slug}">`);
    expect(html).toContain(`<meta property="og:url" content="${ORIGIN}/blog/${post.slug}">`);
  });

  it("is an article, not a website", () => {
    expect(html).toContain('<meta property="og:type" content="article">');
  });

  it("describes itself as a BlogPosting rather than the homepage's WebApplication", () => {
    expect(html).toContain('"@type":"BlogPosting"');
    expect(html).toContain(`"datePublished":"${post.published}"`);
    expect(html).not.toContain("WebApplication");
  });

  it("uses its own title and description", () => {
    expect(html).toContain(`<title>${post.title} — Grand Slam Calendar</title>`);
    expect(html).toContain(post.description);
  });

  it("renders the https feed URL as visible text, not only a webcal link", () => {
    // webcal:// is not a crawlable scheme, and it silently no-ops in desktop
    // browsers with no registered handler.
    expect(html).toContain(`value="${ORIGIN}/slams.ics"`);
  });

  it("carries a working CTA at both the paste step and the end", () => {
    expect((html.match(/class="copy-button"/g) ?? []).length).toBe(2);
    // Each CTA is its own copy scope, so the second button is not dead.
    // subscribe.test.ts clicks both.
    expect((html.match(/class="post-cta" data-copy-scope>/g) ?? []).length).toBe(2);
  });

  it("inherits the shared footer chrome", () => {
    expect(html).toContain("https://buymeacoffee.com/dworkman");
    expect(html).toContain("https://danielworkman.dev");
  });

  it("does not inherit the homepage-only hero", () => {
    expect(html).not.toContain('class="hero"');
    expect(html).toContain('class="page-head"');
  });
});

describe("when-is-the-next-tennis-grand-slam", () => {
  const slug = "when-is-the-next-tennis-grand-slam";

  it("answers with the next tournament and its full dates, first thing", () => {
    const text = textOf(slug, "2026-12-23");

    expect(text.trim()).toMatch(
      /^The next tennis Grand Slam is the Australian Open in Melbourne\. The main draw runs from 17 January to 31 January 2027\./,
    );
  });

  it("says a tournament is on now while it is being played, and what follows it", () => {
    const text = textOf(slug, "2027-01-20");

    expect(text).toContain("The Australian Open is on right now and finishes on 31 January 2027.");
    expect(text).toContain(
      "The next one after that is Roland-Garros (the French Open) in Paris, from 23 May to 6 June 2027.",
    );
  });

  it("still counts the day of the final, and moves on the day after", () => {
    expect(textOf(slug, "2027-01-31")).toContain("The Australian Open is on right now");
    expect(textOf(slug, "2027-02-01")).toContain(
      "The next tennis Grand Slam is Roland-Garros (the French Open)",
    );
  });

  it("rolls into the following year after the US Open", () => {
    expect(textOf(slug, "2026-09-20")).toContain("The next tennis Grand Slam is the Australian Open");
  });

  it("does not name a finished tournament when no future dates are known", () => {
    const text = textOf(slug, "2030-01-01");

    expect(text).not.toContain("2027");
    expect(text).toContain("next season's dates");
  });

  it("does not skip a tournament whose dates have not arrived yet", () => {
    const wimbledon = SEED.find((e) => e.key === "wimbledon")!;
    const partial = [
      ...SEED,
      { ...wimbledon, start: "2028-07-03", endExclusive: "2028-07-17" },
    ];

    const afterTheSeason = textOf(slug, "2027-09-20", partial);
    expect(afterTheSeason).toContain("next season's dates");
    expect(afterTheSeason).not.toContain("2028");
    expect(textOf(slug, "2027-09-05", partial)).not.toContain("The next one after that");
  });

  it("uses the live dates rather than the bundled ones", () => {
    const moved = SEED.map((e) =>
      e.key === "ao" && e.start.startsWith("2027")
        ? { ...e, start: "2027-01-18", endExclusive: "2027-02-02" }
        : e,
    );

    expect(textOf(slug, "2026-12-23", moved)).toContain("from 18 January to 1 February 2027");
  });
});

describe("tennis-grand-slam-schedule", () => {
  const slug = "tennis-grand-slam-schedule";

  it("lists the four majors in order with this season's dates", () => {
    const text = textOf(slug, "2026-12-23");
    const at = ["17 January", "23 May", "28 June", "29 August"].map((d) => text.indexOf(d));

    expect(at.every((i) => i > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("works out the gaps between them from the dates", () => {
    const text = textOf(slug, "2026-12-23");

    expect(text).toContain("16 weeks");
    expect(text).toContain("3 weeks");
    expect(text).toContain("7 weeks");
  });
});

describe("what-is-a-calendar-grand-slam", () => {
  it("defines the term first, then points date-seekers at the dates", () => {
    const text = textOf("what-is-a-calendar-grand-slam", "2026-12-23");

    expect(text.trim()).toMatch(/^A calendar Grand Slam is winning all four majors in the same calendar year\./);
    expect(
      renderBlogPost(ORIGIN, findPost("what-is-a-calendar-grand-slam")!),
    ).toContain('href="/blog/tennis-grand-slam-schedule"');
  });
});

describe.each(POSTS.map((p) => [p.slug, p] as const))("post %s", (_slug, p) => {
  it("fits its title and description in a search result", () => {
    expect(p.title.length).toBeLessThanOrEqual(60);
    expect(p.description.length).toBeLessThanOrEqual(160);
  });

  it("only links to pages that exist", async () => {
    const { document } = openPage(renderBlogPost(ORIGIN, p));
    const paths = [...document.querySelectorAll('main a[href^="/"]')].map(
      (a) => a.getAttribute("href")!,
    );

    for (const path of paths) expect((await fetchPath(path)).status).toBe(200);
  });

  it("offers the subscribe buttons", () => {
    const { document } = openPage(renderBlogPost(ORIGIN, p));

    expect(document.querySelector('main [data-click="google"]')).not.toBeNull();
  });
});

describe("finding the guides", () => {
  it("links them from the footer of every page, so they are not orphaned", async () => {
    for (const path of ["/", "/blog", "/privacy", `/blog/${post.slug}`]) {
      expect(await (await fetchPath(path)).text()).toContain('<a href="/blog">Guides</a>');
    }
  });
});

describe("renderBlogIndex", () => {
  const html = renderBlogIndex(ORIGIN);

  it("lists every post with a link", () => {
    for (const p of POSTS) {
      expect(html).toContain(`href="/blog/${p.slug}"`);
      expect(html).toContain(p.title);
    }
  });

  it("canonicalises to /blog", () => {
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/blog">`);
  });
});

describe("routing", () => {
  it("serves the blog index", async () => {
    const res = await fetchPath("/blog");

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=900");
  });

  it("serves a post", async () => {
    const res = await fetchPath(`/blog/${post.slug}`);

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(await res.text()).toContain(post.title);
  });

  it("redirects the trailing slash rather than 404ing it", async () => {
    const res = await fetchPath("/blog/");

    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("/blog");
  });

  it("returns an HTML 404 for an unknown slug", async () => {
    const res = await fetchPath("/blog/not-a-real-post");

    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(await res.text()).toContain("That page does not exist.");
  });

  it("returns the same 404 for an unknown path", async () => {
    const res = await fetchPath("/nowhere");

    expect(res.status).toBe(404);
    // Short cache: a URL that later becomes a real post must not stay cached missing.
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=300");
  });

  it("sets the shared HTML security headers on blog routes too", async () => {
    const res = await fetchPath("/blog");

    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("still serves the feed and the homepage", async () => {
    expect((await fetchPath("/slams.ics")).status).toBe(200);
    expect((await fetchPath("/")).status).toBe(200);
  });
});

describe("the guides on the live site", () => {
  it.each(["when-is-the-next-tennis-grand-slam", "tennis-grand-slam-schedule"])(
    "%s shows the dates in KV, not the bundled ones",
    async (slug) => {
      // Two years out, so the test does not depend on today's date.
      const year = new Date().getUTCFullYear() + 2;
      const events = [
        { key: "ao", start: `${year}-01-19`, endExclusive: `${year}-02-03` },
        { key: "rg", start: `${year}-05-25`, endExclusive: `${year}-06-09` },
        { key: "wimbledon", start: `${year}-06-30`, endExclusive: `${year}-07-14` },
        { key: "usopen", start: `${year}-08-31`, endExclusive: `${year}-09-15` },
      ].map((dates) => ({ ...SEED.find((e) => e.key === dates.key)!, ...dates }));

      const res = await fetchPath(`/blog/${slug}`, { "feed:events": JSON.stringify(events) });

      expect(await res.text()).toContain(`19 January to 2 February ${year}`);
    },
  );
});

describe("sitemap", () => {
  it("enumerates the homepage, the blog index and every post", async () => {
    const xml = await (await fetchPath("/sitemap.xml")).text();

    expect(xml).toContain(`<loc>${ORIGIN}/</loc>`);
    expect(xml).toContain(`<loc>${ORIGIN}/blog</loc>`);
    for (const p of POSTS) {
      expect(xml).toContain(`<loc>${ORIGIN}/blog/${p.slug}</loc>`);
    }
    expect(xml).toContain(`<loc>${ORIGIN}/privacy</loc>`);
    expect((xml.match(/<url>/g) ?? []).length).toBe(3 + POSTS.length);
  });

  it("gives a lastmod to posts that only change by hand", async () => {
    const xml = await (await fetchPath("/sitemap.xml")).text();
    const lastmodOf = (path: string) =>
      xml.match(new RegExp(`<loc>${ORIGIN}${path}</loc>\\s*<lastmod>(.*?)</lastmod>`))?.[1];

    expect(lastmodOf(`/blog/${post.slug}`)).toBe(post.published);
    expect(lastmodOf("/blog/what-is-a-calendar-grand-slam")).toBe("2026-12-23");
    // These change with the feed, so any fixed date would soon be wrong.
    expect(lastmodOf("/")).toBeUndefined();
    expect(lastmodOf("/blog/when-is-the-next-tennis-grand-slam")).toBeUndefined();
    expect(lastmodOf("/blog/tennis-grand-slam-schedule")).toBeUndefined();
  });
});

/**
 * The mechanical half of the daniel-voice register — the part a reader would not
 * catch but Daniel would. Em-dashes are his single clearest tell, and they are
 * exactly what creeps back into instruction copy as an aside.
 *
 * This pins the rules that can be checked; tone still needs a human.
 */
describe("published prose follows the daniel-voice never-list", () => {
  const prose = POSTS.map((p) =>
    [
      p.title,
      p.description,
      p.lede,
      p.body({ httpsFeedUrl: "u", webcalFeedUrl: "u", events: SEED, now: new Date("2026-12-23") }),
    ].join("\n"),
  ).join("\n");

  it("uses no em-dashes", () => {
    expect(prose).not.toContain("—");
  });

  it("uses no semicolons", () => {
    // HTML entities are markup, not punctuation, so they do not count.
    expect(prose.replace(/&(?:#\d+|\w+);/g, "")).not.toContain(";");
  });

  it("puts no comma before and/or", () => {
    expect(prose.match(/,\s+(?:and|or)\b/g)).toBeNull();
  });

  it("uses none of the banned filler", () => {
    for (const phrase of ["delve", "leverage", "utilise", "seamless", "unlock", "that said"]) {
      expect(prose.toLowerCase()).not.toContain(phrase);
    }
  });
});
