// Where to send someone after sign-in or joining. Only pages inside the given
// group, so a link can't bounce people to another site or group.
export function safeGroupPath(slug: string, path: string | null | undefined) {
  if (!path) return null;
  const prefix = `/g/${slug}`;
  if (path !== prefix && !path.startsWith(`${prefix}/`) && !path.startsWith(`${prefix}?`)) return null;
  if (path.includes("//") || path.includes("\\") || path.includes("..")) return null;
  return path.slice(0, 500);
}
