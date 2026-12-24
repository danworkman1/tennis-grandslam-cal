export const CLICK_BUTTONS = ["apple", "google", "outlook", "copy"] as const;
export type ClickButton = (typeof CLICK_BUTTONS)[number];

export const isClickButton = (value: string): value is ClickButton =>
  (CLICK_BUTTONS as readonly string[]).includes(value);

/**
 * Daily totals per subscribe button, and nothing else: no IP, no user agent, no
 * cookie. That is what lets it run without asking for consent.
 *
 * D1 rather than KV because KV has no atomic increment, so two clicks landing
 * together would overwrite each other. A Durable Object could count too, but it would
 * cost this project the preview links Cloudflare puts on each PR, and Cloudflare won't
 * roll back past the release that adds one.
 */
export async function countClick(db: D1Database, button: ClickButton): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  await db
    .prepare(
      `INSERT INTO subscribe_clicks (day, button, count) VALUES (?, ?, 1)
       ON CONFLICT (day, button) DO UPDATE SET count = count + 1`,
    )
    .bind(day, button)
    .run();
}

/** `{ "2027-01-17": { apple: 2, google: 1 } }`, oldest day first. */
export async function clickTotals(db: D1Database): Promise<Record<string, Record<string, number>>> {
  const { results } = await db
    .prepare("SELECT day, button, count FROM subscribe_clicks ORDER BY day")
    .all<{ day: string; button: string; count: number }>();

  const totals: Record<string, Record<string, number>> = {};
  for (const { day, button, count } of results) (totals[day] ??= {})[button] = count;
  return totals;
}
