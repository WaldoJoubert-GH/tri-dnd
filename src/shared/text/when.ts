/** "just now", "5 minutes ago", then the date. */
export function when(at: number) {
  const then = new Date(at);
  const minutes = Math.round((Date.now() - then.getTime()) / 60_000);
  const ago = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes < 1) return "just now";
  if (minutes < 60) return ago.format(-minutes, "minute");
  if (minutes < 60 * 24) return ago.format(-Math.round(minutes / 60), "hour");
  return then.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
