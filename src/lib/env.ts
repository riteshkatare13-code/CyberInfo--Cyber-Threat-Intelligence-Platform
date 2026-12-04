/**
 * Reads an environment variable and strips accidental wrapping quotes and
 * surrounding whitespace. Some .env loaders (or manual edits) leave literal
 * quote characters in the value — e.g. SUPABASE_URL='"https://x.supabase.co"'
 * becomes the 25-char string `"https://x.supabase.co"` instead of a clean
 * URL, which breaks every request with an opaque low-level fetch error.
 */
export function cleanEnv(name: string): string | undefined {
  const raw = process.env[name];
  if (raw == null) return undefined;
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value || undefined;
}
