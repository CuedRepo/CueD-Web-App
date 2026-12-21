// Where to send someone after sign-in (?next=). Only paths on this site: "/me", "/w/abc?book=1".
// Browsers read "\" as "/", so "/\evil.com" means "//evil.com" (another site); tabs and newlines are dropped from
// URLs, so "/\t/evil.com" does the same. Anything with a backslash or control character is refused.

export function safeNextPath(n: unknown, fallback = "/"): string {
  const s = typeof n === "string" ? n : n == null ? "" : String(n);
  if (!s.startsWith("/") || s.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(s)) return fallback;
  return s;
}
