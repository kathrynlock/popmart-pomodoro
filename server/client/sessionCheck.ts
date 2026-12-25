// The auth client keeps the signed-in user when a session check fails, but on a page's first check
// there is no user to keep yet. Only a 401, or an answer with no user, means signed out.
export function sessionCheckFailed(session: { data: unknown; error: unknown }): boolean {
  if (session.data != null || session.error == null) return false;
  return (session.error as { status?: number }).status !== 401;
}
