/**
 * True when a state-changing request came from the same origin. Requests
 * without an Origin header (server-to-server, curl) are allowed; a forged
 * cross-origin browser request is rejected.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}
