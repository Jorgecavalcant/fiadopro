export function redactInvitePath(path: string): string {
  return path.replace(/(\/api\/public\/invites\/)[^/]+/i, '$1[redacted]');
}
