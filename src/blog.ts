import { escapeHtml } from "./html.js";
import { renderPage, renderSiteNav, renderSubscribeCta } from "./layout.js";
import { SEED, type SlamEvent, type SlamKey } from "./seed.js";
import {
  inclusiveEnd,
  longDate,
  longRange,
  remainingEvents,
  seasonEvents,
  SLAM_DETAILS,
} from "./slams.js";
import { SUBSCRIBE_SCRIPT } from "./subscribe.js";

/**
 * Posts live as plain TS modules in the POSTS array below.
 *
 * This is deliberately the least machinery that works. There is no markdown
 * pipeline and no KV-backed content, because both cost more than they return at
 * the volume this site will realistically reach. `body` is a function rather than
 * a string so a post can inline the subscribe CTA at the point in the copy where
 * the reader is meant to act, with the URLs already resolved for the host serving
 * the request.
 *
 * Promotion path: at around five posts, the ergonomics flip and this should become
 * markdown pre-rendered to HTML at build time. The BlogPost shape is the seam —
 * swap how `body` is produced and nothing else here has to change.
 */
export type PostContext = {
  httpsFeedUrl: string;
  webcalFeedUrl: string;
  /** Live dates, so a post can quote them without going stale. */
  events: SlamEvent[];
  now: Date;
};

export type BlogPost = {
  slug: string;
  title: string;
  /** Meta description. Written for the SERP, not as a summary of the page. */
  description: string;
  /** Shown under the H1. */
  lede: string;
  /** "YYYY-MM-DD". Hand-edited; also feeds the sitemap's lastmod. */
  published: string;
  updated?: string;
  /** Shows live dates, so it changes without an edit and gets no lastmod. */
  selfUpdating?: true;
  body: (ctx: PostContext) => string;
};

const SUBSCRIBE_POST: BlogPost = {
  slug: "add-tennis-grand-slams-to-your-calendar",
  title: "How to add the tennis Grand Slams to your calendar",
  description:
    "Subscribe to the Australian Open, Roland-Garros, Wimbledon and US Open in Apple Calendar, Google Calendar or Outlook. One URL, no account, updates itself.",
  lede: "One subscription URL, three apps, about a minute. The dates then keep themselves current, including when a tournament moves.",
  published: "2026-07-28",
  body: ({ httpsFeedUrl, webcalFeedUrl }) => `        <p>Most people add tennis dates to their calendar by typing them in once. That works right up until a tournament shifts and nobody tells you. A calendar <em>subscription</em> avoids that: your app stores a URL, checks it on its own schedule and applies changes when they happen.</p>

        <p>Here's how to set that up for the four majors. Everything below uses the one address.</p>

        <h2>The address you need</h2>

        <p>Copy this. It's the same URL for every app and every device and it doesn't change as dates update.</p>

${renderSubscribeCta({
  httpsFeedUrl,
  heading: "The subscription URL",
  blurb: "Paste this wherever your calendar asks for a URL. Nothing to sign up for.",
})}

        <h2>Apple Calendar (iPhone, iPad, Mac)</h2>

        <p>On iPhone or iPad, open <strong>Settings</strong> → <strong>Apps</strong> → <strong>Calendar</strong> → <strong>Calendar Accounts</strong> → <strong>Add Account</strong> → <strong>Other</strong>, then choose <strong>Add Subscribed Calendar</strong> and paste the URL.</p>

        <p>On a Mac, open Calendar and choose <strong>File</strong> → <strong>New Calendar Subscription</strong>, then paste the URL. Set <em>Auto-refresh</em> to daily or weekly. Anything more frequent is wasted, since the source only gets checked once a week.</p>

        <p>If you're reading this on the device you want the calendar on, <a href="${webcalFeedUrl}">this link opens Apple Calendar directly</a> and skips the menus.</p>

        <h2>Google Calendar</h2>

        <p>Google Calendar can only add a subscription on the web. The mobile apps can't do it. That's the single most common reason people give up on this.</p>

        <p>Go to <a href="https://calendar.google.com" rel="noopener">calendar.google.com</a>, open <strong>Settings</strong>, choose <strong>Add calendar</strong> → <strong>From URL</strong>, paste the address and confirm. It then syncs down to the phone app on its own.</p>

        <p>Google refreshes external calendars on its own schedule and it isn't quick. Expect up to 24 hours for a change to show. That's Google's behaviour for every subscribed calendar, not something this feed controls.</p>

        <h2>Outlook</h2>

        <p>In Outlook on the web, open <strong>Calendar</strong>, choose <strong>Add calendar</strong> → <strong>Subscribe from web</strong>, paste the URL, give it a name and save.</p>

        <p>Desktop Outlook picks the subscription up once it syncs with the same account.</p>

        <h2>What you actually get</h2>

        <ul>
          <li>Four all-day events a year, one per major, spanning the full main draw.</li>
          <li>No match times, no draws, no scores. This is for planning a season, not following a tournament.</li>
          <li>No account, no signup, no access to anything of yours. Your app reads the same public file as everyone else.</li>
        </ul>

        <p>If a tournament's published dates move, the feed picks the change up on its weekly check and your calendar applies it whenever it next refreshes. Nothing to do at your end!</p>

        <h2>Removing it</h2>

        <p>Delete or unsubscribe from the calendar in whichever app you added it to. It's a separate calendar, so removing it leaves everything else untouched.</p>

${renderSubscribeCta({
  httpsFeedUrl,
  heading: "Ready when you are",
  blurb: "Same URL as above. Grab it and you're set for the season.",
})}`,
};

/** How each major reads mid-sentence. Both French names, because people search for both. */
const IN_PROSE: Record<SlamKey, string> = {
  ao: "the Australian Open",
  rg: "Roland-Garros (the French Open)",
  wimbledon: "Wimbledon",
  usopen: "the US Open",
};

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function renderDatesTable(events: SlamEvent[]): string {
  const rows = events
    .map((event) => {
      const { shortName, city, surface } = SLAM_DETAILS[event.key];
      return `            <tr><th scope="row">${shortName}</th><td>${longRange(event)}</td><td>${city}</td><td>${surface}</td></tr>`;
    })
    .join("\n");
  return `        <div class="table-scroll">
          <table>
            <thead><tr><th scope="col">Tournament</th><th scope="col">Main draw</th><th scope="col">City</th><th scope="col">Surface</th></tr></thead>
            <tbody>
${rows}
            </tbody>
          </table>
        </div>`;
}

function nextSlamAnswer([next, after]: SlamEvent[], now: Date): string {
  if (!next) {
    return "The season is over and next season's dates aren't in yet. They'll show up here as soon as they are.";
  }
  const name = IN_PROSE[next.key];
  const { city } = SLAM_DETAILS[next.key];
  if (next.start > now.toISOString().slice(0, 10)) {
    return `The next tennis Grand Slam is <strong>${name}</strong> in ${city}. The main draw runs from <strong>${longRange(next)}</strong>.`;
  }
  const onNow = `<strong>${capitalise(name)}</strong> is on right now and finishes on ${longDate(inclusiveEnd(next.endExclusive))}.`;
  return after
    ? `${onNow} The next one after that is ${IN_PROSE[after.key]} in ${SLAM_DETAILS[after.key].city}, from ${longRange(after)}.`
    : onNow;
}

const NEXT_SLAM_POST: BlogPost = {
  slug: "when-is-the-next-tennis-grand-slam",
  title: "When is the next tennis Grand Slam?",
  description:
    "The next tennis Grand Slam, when it starts and finishes and where it's played. The dates on this page update themselves after every final.",
  lede: "When a tournament finishes, this page moves on to the next one by itself.",
  published: "2026-12-23",
  selfUpdating: true,
  body: ({ httpsFeedUrl, events, now }) => {
    const remaining = remainingEvents(events, now);
    return `        <p>${nextSlamAnswer(remaining, now)}</p>

${remaining.length > 0 ? `        <h2>Upcoming Grand Slams</h2>\n\n${renderDatesTable(remaining.slice(0, 4))}\n` : ""}
        <p>For how the season fits together, have a look at the <a href="/blog/tennis-grand-slam-schedule">full Grand Slam schedule</a>.</p>

        <h2>Why some sites show an earlier start</h2>

        <p>The dates here are for the main draw, which is when the big names start playing. Qualifying happens the week before and some sites count it.</p>

        <p>The Australian Open is a good example. Its opening week is qualifying and exhibition matches, so you'll often see it listed about six days before the main draw begins.</p>

${renderSubscribeCta({
  httpsFeedUrl,
  heading: "Save yourself looking it up",
  blurb: "Subscribe once and the next Grand Slam is already in your calendar, along with the ones after it. Nothing to sign up for.",
})}`;
  },
};

/** Whole weeks between one final and the next first ball. */
function weeksBetween(earlier: SlamEvent, later: SlamEvent): number {
  return Math.round((Date.parse(later.start) - Date.parse(earlier.endExclusive)) / (7 * 86_400_000));
}

const SCHEDULE_POST: BlogPost = {
  slug: "tennis-grand-slam-schedule",
  title: "Tennis Grand Slam schedule: the four majors in order",
  description:
    "The tennis Grand Slam schedule in order, from the Australian Open to the US Open. Dates, host cities, surfaces and how long you wait between each one.",
  lede: "The season runs from January to September. Here's what's on when and how it fits together.",
  published: "2026-12-23",
  selfUpdating: true,
  body: ({ httpsFeedUrl, events, now }) => {
    const season = seasonEvents(events, now) as [SlamEvent, SlamEvent, SlamEvent, SlamEvent];
    const [ao, rg, wimbledon, usopen] = season;
    return `        <p>There are four Grand Slams a year. People also call them the majors and they're the same four tournaments.</p>

        <h2>The ${ao.start.slice(0, 4)} Grand Slam schedule</h2>

${renderDatesTable(season)}

        <p>These are main draw dates. Qualifying starts the week before each one.</p>

        <p>Just want the next one? Here's <a href="/blog/when-is-the-next-tennis-grand-slam">when the next Grand Slam starts</a>.</p>

        <h2>How long you wait between each one</h2>

        <p>The big gap comes early. Once the Australian Open final is done it's about ${weeksBetween(ao, rg)} weeks until Roland-Garros.</p>

        <p>Then it gets busy. Wimbledon starts about ${weeksBetween(rg, wimbledon)} weeks after the Roland-Garros final, which is all the time players get to swap clay for grass. The US Open follows about ${weeksBetween(wimbledon, usopen)} weeks after Wimbledon finishes.</p>

        <h2>What day each one starts</h2>

        <p>Three of the four start on a Sunday and run for 15 days. Roland-Garros went first in 2006. The Australian Open followed in 2024 and the US Open made the switch in 2025.</p>

        <p>Wimbledon is the holdout. It still starts on a Monday and runs for 14 days.</p>

        <h2>Why the dates change every year</h2>

        <p>Each tournament sticks to roughly the same week of the year, so the actual dates slide by a day or so each season. They're set well ahead. The 2027 dates were on the ATP Tour calendar by January 2026.</p>

${renderSubscribeCta({
  httpsFeedUrl,
  heading: "Put the whole schedule in your calendar",
  blurb: "All four majors, every season, in the calendar you already use. If a date moves, it moves in your calendar too.",
})}`;
  },
};

const CALENDAR_SLAM_POST: BlogPost = {
  slug: "what-is-a-calendar-grand-slam",
  title: "What is a calendar Grand Slam in tennis?",
  description:
    "A calendar Grand Slam means winning all four tennis majors in one year. Here's who has done it in singles and how it differs from a career Grand Slam.",
  lede: "It's one of the hardest things to do in tennis. Only five players have managed it in the main singles draws.",
  published: "2026-12-23",
  body: ({ httpsFeedUrl }) => `        <p>A calendar Grand Slam is winning all four majors in the same calendar year. That's the Australian Open, Roland-Garros, Wimbledon and the US Open, all in one season.</p>

        <p>After the tournament dates instead? They're in the <a href="/blog/tennis-grand-slam-schedule">Grand Slam schedule</a>.</p>

        <h2>Who has won one</h2>

        <ul>
          <li>Don Budge in 1938</li>
          <li>Maureen Connolly in 1953</li>
          <li>Rod Laver in 1962 and again in 1969</li>
          <li>Margaret Court in 1970</li>
          <li>Steffi Graf in 1988</li>
        </ul>

        <p>Laver is the only one to do it twice. Graf won Olympic gold in the same year as well, which is known as a Golden Slam.</p>

        <p>In wheelchair singles, Diede de Groot and Dylan Alcott both completed a Golden Slam in 2021.</p>

        <h2>Calendar Grand Slam or career Grand Slam?</h2>

        <p>A career Grand Slam is winning each of the four at least once, in any year. It's still a huge achievement and a lot more players have one.</p>

        <p>There's also a version in between, where a player holds all four titles at once but across two seasons. Novak Djokovic did that from Wimbledon in 2015 to Roland-Garros in 2016.</p>

        <h2>Why it almost never happens</h2>

        <p>You have to win 28 matches in a row at the majors, on hard court, clay and grass, between January and September. One bad day ends it.</p>

        <p>Djokovic got within one match in 2021. He won the first three majors and then lost the US Open final.</p>

${renderSubscribeCta({
  httpsFeedUrl,
  heading: "Watch the next attempt",
  blurb: "It starts again every January. Subscribe and all four majors turn up in your calendar.",
})}`,
};

export const POSTS: BlogPost[] = [
  SUBSCRIBE_POST,
  NEXT_SLAM_POST,
  SCHEDULE_POST,
  CALENDAR_SLAM_POST,
];

export function findPost(slug: string): BlogPost | undefined {
  return POSTS.find((post) => post.slug === slug);
}

/** Newest first. */
export function sortedPosts(): BlogPost[] {
  return [...POSTS].sort((a, b) => b.published.localeCompare(a.published));
}

function feedUrls(origin: string) {
  const baseUrl = origin.replace(/\/+$/, "");
  const httpsFeedUrl = `${baseUrl}/slams.ics`;
  return {
    baseUrl,
    httpsFeedUrl: escapeHtml(httpsFeedUrl),
    webcalFeedUrl: escapeHtml(httpsFeedUrl.replace(/^https?:\/\//i, "webcal://")),
  };
}

export function renderBlogPost(
  origin: string,
  post: BlogPost,
  events: SlamEvent[] = SEED,
  now: Date = new Date(),
): string {
  const { baseUrl, httpsFeedUrl, webcalFeedUrl } = feedUrls(origin);
  const canonicalUrl = escapeHtml(`${baseUrl}/blog/${post.slug}`);
  const dateShown = post.updated ?? post.published;

  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    url: `${baseUrl}/blog/${post.slug}`,
    datePublished: post.published,
    ...(post.updated ? { dateModified: post.updated } : {}),
    author: { "@type": "Person", name: "Daniel Workman", url: "https://danielworkman.dev" },
  }).replace(/</g, "\\u003c");

  return renderPage({
    head: {
      title: `${escapeHtml(post.title)} — Grand Slam Calendar`,
      description: escapeHtml(post.description),
      canonicalUrl,
      ogTitle: escapeHtml(post.title),
      ogDescription: escapeHtml(post.description),
      ogType: "article",
      structuredData,
    },
    feedUrl: httpsFeedUrl,
    scripts: SUBSCRIBE_SCRIPT,
    content: `  <header class="page-head">
${renderSiteNav()}
    <div class="page-head__inner shell">
      <h1>${escapeHtml(post.title)}</h1>
      <p class="page-head__lede">${escapeHtml(post.lede)}</p>
      <p class="page-head__meta"><time datetime="${escapeHtml(dateShown)}">${escapeHtml(longDate(dateShown))}</time></p>
    </div>
  </header>

  <main id="main">
    <section class="section shell">
      <div class="prose">
${post.body({ httpsFeedUrl, webcalFeedUrl, events, now })}
      </div>
    </section>
  </main>`,
  });
}

export function renderBlogIndex(origin: string): string {
  const { baseUrl, httpsFeedUrl } = feedUrls(origin);
  const canonicalUrl = escapeHtml(`${baseUrl}/blog`);
  const posts = sortedPosts();

  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Grand Slam Calendar",
    url: `${baseUrl}/blog`,
  }).replace(/</g, "\\u003c");

  const items = posts
    .map(
      (post) => `        <li>
          <a href="/blog/${escapeHtml(post.slug)}">
            <h2>${escapeHtml(post.title)}</h2>
            <p>${escapeHtml(post.description)}</p>
            <time datetime="${escapeHtml(post.published)}">${escapeHtml(longDate(post.published))}</time>
          </a>
        </li>`,
    )
    .join("\n");

  return renderPage({
    head: {
      title: "Guides — Grand Slam Calendar",
      description:
        "Short, practical guides to getting the tennis majors into whichever calendar app you already use.",
      canonicalUrl,
      ogTitle: "Guides — Grand Slam Calendar",
      ogDescription:
        "Short, practical guides to getting the tennis majors into whichever calendar app you already use.",
      structuredData,
    },
    feedUrl: httpsFeedUrl,
    content: `  <header class="page-head">
${renderSiteNav()}
    <div class="page-head__inner shell">
      <h1>Guides</h1>
      <p class="page-head__lede">Short and practical. Mostly about getting the majors into whichever calendar app you already use.</p>
    </div>
  </header>

  <main id="main">
    <section class="section shell">
      <ul class="post-list">
${items}
      </ul>
    </section>
  </main>`,
  });
}
