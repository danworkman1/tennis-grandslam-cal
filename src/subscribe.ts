import { escapeHtml } from "./html.js";

/**
 * One link per calendar app, because no single link works everywhere. `webcal://`
 * opens Apple Calendar but does nothing in a browser with no handler for it, which
 * is most people on Google or Outlook.
 *
 * Neither Google nor Microsoft documents these URLs. They are the formats the big
 * add-to-calendar libraries use. Google wants the webcal address, Outlook the https one.
 *
 * Google also needs a different address each time, hence the random `g`, which the feed
 * ignores. It keeps one copy of a feed per address and shares it between subscribers. If
 * that copy is private, everyone else gets "You don't have access", and the copy for the
 * plain address already is.
 */
export function subscribeLinks(httpsFeedUrl: string) {
  const webcalFeedUrl = httpsFeedUrl.replace(/^https?:/i, "webcal:");
  const googleFeedUrl = `${webcalFeedUrl}?g=${crypto.randomUUID().slice(0, 8)}`;
  return {
    apple: webcalFeedUrl,
    google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(googleFeedUrl)}`,
    outlook:
      `https://outlook.live.com/calendar/0/addfromweb/?url=${encodeURIComponent(httpsFeedUrl)}` +
      `&name=${encodeURIComponent("Tennis Grand Slams")}`,
  };
}

// Google and Outlook are web pages, so they open in a new tab and leave the site up. Apple's
// webcal link opens an app, and a new tab would only leave a blank one behind.
export function renderSubscribeLinks(httpsFeedUrl: string): string {
  const links = subscribeLinks(httpsFeedUrl);
  return `<a class="button button--primary" data-click="apple" href="${escapeHtml(links.apple)}">Apple</a>
          <a class="button button--primary" data-click="google" href="${escapeHtml(links.google)}" target="_blank" rel="noopener">Google</a>
          <a class="button button--primary" data-click="outlook" href="${escapeHtml(links.outlook)}" target="_blank" rel="noopener">Outlook.com</a>`;
}

export const GOOGLE_NOTE =
  "Google Calendar only takes new subscriptions on a computer. They show up on your phone after that.";

/**
 * Copy buttons, plus a beacon for anything marked `data-click`. The beacon carries
 * only the button's name (see clicks.ts).
 *
 * Each copy button talks to the status line and field in its own `[data-copy-scope]`,
 * so a page can carry several. The homepage hero has no field, so when the clipboard is
 * blocked it hands over to the manual setup panel's.
 */
export const SUBSCRIBE_SCRIPT = `  <script>
    (() => {
      document.addEventListener("click", (event) => {
        const target = event.target instanceof Element && event.target.closest("[data-click]");
        if (target) navigator.sendBeacon("/click/" + target.dataset.click);
      });

      document.querySelectorAll(".feed-url").forEach((field) => {
        field.addEventListener("focus", () => field.select());
        field.addEventListener("click", () => field.select());
      });

      document.querySelectorAll("[data-copy-url]").forEach((button) => {
        const scope = button.closest("[data-copy-scope]");
        const status = scope.querySelector(".copy-status");
        const label = button.querySelector("span");

        button.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(button.dataset.copyUrl);
            label.textContent = "Copied";
            status.textContent = "Calendar URL copied. Paste it into your calendar app.";
            window.setTimeout(() => { label.textContent = "Copy URL"; }, 2200);
          } catch {
            const manual = scope.querySelector(".feed-url")
              ? scope
              : document.querySelector("#subscribe [data-copy-scope]");
            const field = manual.querySelector(".feed-url");
            manual.querySelector(".copy-status").textContent =
              "Copy was blocked. Select the URL above and copy it manually.";
            field.scrollIntoView({ block: "center" });
            field.focus({ preventScroll: true });
            field.select();
          }
        });
      });
    })();
  </script>`;
