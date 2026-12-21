const EVENT = "vyzun:support";
/** Opens the Contact Support form from anywhere (footer, legal pages, checkout, Settings). */
export function openSupport(subject = "VYZUN support request") {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: subject }));
}
export function onSupportRequest(handler: (subject: string) => void) {
  const listener = (event: Event) => handler((event as CustomEvent<string>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
