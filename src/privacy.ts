import { escapeHtml } from "./html.js";
import { renderPage, renderSiteNav } from "./layout.js";

export function renderPrivacyPage(origin: string): string {
  const baseUrl = origin.replace(/\/+$/, "");
  const description =
    "What Grand Slam Calendar collects, which cookies it uses and how to turn them off.";

  return renderPage({
    head: {
      title: "Privacy — Grand Slam Calendar",
      description,
      canonicalUrl: escapeHtml(`${baseUrl}/privacy`),
      ogTitle: "Privacy — Grand Slam Calendar",
      ogDescription: description,
      structuredData: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: "Privacy",
        url: `${baseUrl}/privacy`,
      }).replace(/</g, "\\u003c"),
    },
    feedUrl: escapeHtml(`${baseUrl}/slams.ics`),
    content: `  <header class="page-head">
${renderSiteNav()}
    <div class="page-head__inner shell">
      <h1>Privacy</h1>
      <p class="page-head__lede">There are no accounts here and nothing is sold. This is everything the site does collect.</p>
    </div>
  </header>

  <main id="main">
    <section class="section shell">
      <div class="prose">
        <p>Grand Slam Calendar is run by Daniel Workman. You can get in touch through <a href="https://danielworkman.dev">danielworkman.dev</a>.</p>

        <h2>Google Analytics, only if you accept</h2>
        <p>If you accept the cookie prompt, Google Analytics records the pages you visit, how you found the site, your rough location and the type of device you're using. It sets cookies called <code>_ga</code> and <code>_ga_715P6L1NGX</code>, which last up to two years. Google processes this and may do so outside your country, including in the United States. The advertising features are turned off.</p>
        <p>If you reject it, nothing loads from Google and no cookies are set. Your answer is saved in your browser for six months so you don't get asked on every visit.</p>
        <p>You can change your mind whenever you like with <strong>Cookie settings</strong> at the bottom of any page. Rejecting there also deletes the Google Analytics cookies.</p>

        <h2>Cloudflare</h2>
        <p>Cloudflare hosts the site and the calendar feed. It processes each request, including your IP address, to deliver the page and keep the site secure. It also keeps request logs for up to a week, which are there for fixing problems. Cloudflare Web Analytics also counts page views and measures how fast pages load. It doesn't use cookies.</p>

        <h2>Subscribe buttons</h2>
        <p>The site keeps a daily total of how many times each subscribe button is pressed. It's a number per button. Nothing about you is stored with it.</p>
        <p>The Google button also puts a random code in the calendar address, because Google needs a different address for each person. The code shows up in Cloudflare's request logs when Google checks for new dates. This site can't tell who it belongs to.</p>

        <h2>Your calendar</h2>
        <p>Subscribing doesn't give this site any access to your calendar. Your app downloads the same public file as everyone else.</p>

        <h2>Your rights</h2>
        <p>Depending on where you live, you can ask for a copy of any data about you or ask for it to be deleted. You can also complain to your local data protection regulator.</p>
      </div>
    </section>
  </main>`,
  });
}
