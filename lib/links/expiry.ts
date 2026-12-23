/** A stored time as the text a datetime-local input wants, in this device's time zone. */
export function toLocalInput(iso: string): string {
  const time = new Date(iso);
  return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/**
 * The exact moment to send for what the input shows. An unchanged field sends the
 * stored time back: when clocks are set back, one local hour happens twice, and
 * reading the text again could move the time by an hour.
 */
export function toInstant(local: string, stored: string | null): string {
  if (!local) return "";
  if (stored && local === toLocalInput(stored)) return stored;
  const time = new Date(local);
  return Number.isNaN(time.getTime()) ? "incomplete" : time.toISOString();
}

/** Reads a moment that names its time zone. Without one, the server would guess its own. */
export function readInstant(text: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(text)) return null;
  const time = new Date(text);
  return Number.isNaN(time.getTime()) ? null : time;
}
