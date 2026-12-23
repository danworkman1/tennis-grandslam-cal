const GA_ID = "G-715P6L1NGX";

/**
 * Google Analytics, behind an opt-in. EU and UK rules want a yes before any
 * analytics cookie is set, a "no" that is as easy as the "yes" and a way back, so
 * nothing is requested from Google until someone accepts.
 *
 * Everyone gets asked, not just Europe: it is one rule to reason about, and it
 * does not depend on guessing where a visitor is.
 */
export const CONSENT_BANNER = `  <section class="consent" aria-label="Analytics cookies" hidden>
    <p>OK to use Google Analytics cookies? They show how people find and use this site. They stay off unless you accept. <a href="/privacy">Privacy details</a></p>
    <div class="consent__actions">
      <button class="consent__button" type="button" data-consent="denied">Reject</button>
      <button class="consent__button" type="button" data-consent="granted">Accept</button>
    </div>
  </section>`;

export const CONSENT_SCRIPT = `  <script>
    (() => {
      // Production only, so localhost and workers.dev previews never send hits.
      if (!["grandslamcalendar.com", "www.grandslamcalendar.com"].includes(location.hostname)) return;

      const KEY = "analytics-consent";
      const SIX_MONTHS = 180 * 86400000;
      const banner = document.querySelector(".consent");
      let loaded = false;

      function savedChoice() {
        try {
          const saved = JSON.parse(localStorage.getItem(KEY));
          return saved && Date.now() - saved.at < SIX_MONTHS ? saved.choice : null;
        } catch {
          return null; // storage blocked, so ask
        }
      }

      function loadAnalytics() {
        window["ga-disable-${GA_ID}"] = false;
        if (loaded) return;
        loaded = true;
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        window.gtag("js", new Date());
        // The banner asks about analytics only, so the advertising features stay off.
        window.gtag("config", "${GA_ID}", {
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
        });
        const script = document.createElement("script");
        script.async = true;
        script.src = "https://www.googletagmanager.com/gtag/js?id=${GA_ID}";
        document.head.appendChild(script);
      }

      function stopAnalytics() {
        window["ga-disable-${GA_ID}"] = true;
        document.cookie.split("; ").forEach((cookie) => {
          const name = cookie.split("=")[0];
          if (name.startsWith("_ga")) {
            document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=grandslamcalendar.com";
          }
        });
      }

      banner.querySelectorAll("[data-consent]").forEach((button) => {
        button.addEventListener("click", () => {
          const choice = button.dataset.consent;
          try {
            localStorage.setItem(KEY, JSON.stringify({ choice, at: Date.now() }));
          } catch {
            // Storage blocked: the choice still holds for this page.
          }
          banner.hidden = true;
          if (choice === "granted") loadAnalytics();
          else stopAnalytics();
        });
      });

      document.querySelectorAll("[data-consent-open]").forEach((button) => {
        button.addEventListener("click", () => {
          banner.hidden = false;
          banner.querySelector("button").focus();
        });
      });

      const choice = savedChoice();
      if (choice === "granted") {
        loadAnalytics();
      } else {
        // Analytics ran without asking before this prompt existed, so clear what it left.
        stopAnalytics();
        if (choice !== "denied") banner.hidden = false;
      }

      // A page that was already running analytics has to notice a "no" given in another
      // tab, or given on a later page before the Back button brought this one back.
      const stopIfRejected = () => { if (savedChoice() === "denied") stopAnalytics(); };
      window.addEventListener("storage", stopIfRejected);
      window.addEventListener("pageshow", stopIfRejected);
    })();
  </script>`;
