const ABSOLUTE_HTTP_URL_PATTERN = /^https?:\/\//i;
const URI_SCHEME_PATTERN = /^[a-z][a-z\d+.-]*:/i;

export function normalizeRoutePath(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  // Keep absolute HTTP(S) URLs intact for cross-app launch links.
  if (ABSOLUTE_HTTP_URL_PATTERN.test(raw)) {
    return raw;
  }

  // Keep non-HTTP URI schemes intact (for example: mailto:, tel:).
  if (URI_SCHEME_PATTERN.test(raw)) {
    return raw;
  }

  if (raw.startsWith("/")) {
    return raw;
  }

  return `/${raw.replace(/^\/+/, "")}`;
}
