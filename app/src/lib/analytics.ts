export function trackEvent(event: string, properties?: Record<string, unknown>) {
  if (typeof window !== "undefined") {
    const ph = (window as unknown as { posthog?: { capture: (e: string, p?: unknown) => void } }).posthog;
    ph?.capture(event, properties);
  } else if (process.env.NODE_ENV === "development") {
    console.log(`[analytics] ${event}`, properties || {});
  }
}
