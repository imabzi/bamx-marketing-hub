// Fires a GA4 event when Google Analytics is configured (NEXT_PUBLIC_GA_MEASUREMENT_ID);
// a no-op otherwise. Event names match the previous marketing site.
type Gtag = (command: 'event', name: string, params: Record<string, string>) => void;

export function trackEvent(name: string, params: Record<string, string>) {
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  gtag?.('event', name, params);
}
