export const CLICK_BUTTONS = ["apple", "google", "outlook", "copy"] as const;
export type ClickButton = (typeof CLICK_BUTTONS)[number];

type DayCounts = Partial<Record<ClickButton, number>>;

export const isClickButton = (value: string): value is ClickButton =>
  (CLICK_BUTTONS as readonly string[]).includes(value);

/**
 * Daily totals per subscribe button, and nothing else: no IP, no user agent, no
 * cookie. That is what lets it run without asking for consent.
 *
 * A Durable Object rather than KV because KV has no atomic increment, so two
 * clicks landing together would overwrite each other. Here the runtime holds back
 * other requests while a storage call is pending, which makes get-then-put safe.
 */
export class ClickCounter {
  constructor(private state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const { storage } = this.state;
    if (request.method !== "POST") {
      return Response.json(Object.fromEntries(await storage.list<DayCounts>()));
    }

    const button = new URL(request.url).pathname.slice(1) as ClickButton;
    const day = new Date().toISOString().slice(0, 10);
    const counts = (await storage.get<DayCounts>(day)) ?? {};
    await storage.put(day, { ...counts, [button]: (counts[button] ?? 0) + 1 });
    return new Response(null, { status: 204 });
  }
}
