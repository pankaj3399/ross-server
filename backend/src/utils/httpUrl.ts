/**
 * Normalizes a user-supplied link so that only http(s) URLs are ever stored.
 * Bare hosts ("example.com/doc") get an https:// prefix; any other scheme
 * (javascript:, data:, mailto:, ...) is rejected by returning null.
 */
export function normalizeHttpUrl(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  let candidate = value;
  if (!/^https?:\/\//i.test(value)) {
    // "host:8443/path" is a host with a port; anything else before ":" is a scheme.
    if (/^[a-z][a-z0-9+.-]*:(?!\d+(?:[/?#]|$))/i.test(value)) return null;
    candidate = `https://${value}`;
  }

  try {
    const { protocol, hostname } = new URL(candidate);
    return (protocol === "http:" || protocol === "https:") && hostname ? candidate : null;
  } catch {
    return null;
  }
}

export const HTTP_URL_ERROR = "Please enter a valid http:// or https:// URL";
