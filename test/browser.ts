import { Window } from "happy-dom";

/**
 * Loads rendered HTML in a simulated browser and runs its inline scripts, so tests
 * can click things rather than match strings. External scripts are never fetched.
 */
export function openPage(html: string, url = "https://grandslamcalendar.com/") {
  const window = new Window({
    url,
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
      disableJavaScriptFileLoading: true,
      handleDisabledFileLoadingAsSuccess: true,
      disableCSSFileLoading: true,
    },
  });
  const beacons: string[] = [];
  const copied: string[] = [];
  Object.defineProperty(window.navigator, "sendBeacon", {
    configurable: true,
    value: (path: string) => beacons.push(path) > 0,
  });
  Object.defineProperty(window.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (text: string) => void copied.push(text) },
  });
  window.document.write(html);
  return { window, document: window.document, beacons, copied };
}

/** Lets a click handler's awaited clipboard call settle. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
