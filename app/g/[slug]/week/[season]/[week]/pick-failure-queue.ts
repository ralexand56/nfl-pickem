// Pick saves that never got an answer from the server are kept in this
// browser until they can be reported to /api/picks/failures, so an admin can
// see them later. Saves the server did answer are recorded there already.

type QueuedFailure = { gameId: string; pick: "HOME" | "AWAY"; reason: string; failedAt: number };

const MAX_QUEUED = 20;
const keyFor = (groupSlug: string) => `pickem:pick-failures:${groupSlug}`;

function read(groupSlug: string): QueuedFailure[] {
  try {
    const raw = window.localStorage.getItem(keyFor(groupSlug));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(groupSlug: string, items: QueuedFailure[]) {
  try {
    if (items.length === 0) window.localStorage.removeItem(keyFor(groupSlug));
    else window.localStorage.setItem(keyFor(groupSlug), JSON.stringify(items.slice(-MAX_QUEUED)));
  } catch {
    // Storage full or blocked (private mode): nothing more we can do.
  }
}

export function queuePickFailure(groupSlug: string, failure: QueuedFailure) {
  write(groupSlug, [...read(groupSlug), failure]);
}

let flushing = false;

// Sends anything queued. Items stay queued if the report itself can't get through.
export async function flushPickFailures(groupSlug: string) {
  if (flushing) return;
  const items = read(groupSlug);
  if (items.length === 0) return;
  flushing = true;
  try {
    const res = await fetch("/api/picks/failures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ group: groupSlug, failures: items }),
    });
    // 4xx means it will never be accepted (signed out, left the group), so
    // drop it rather than retry forever.
    if (res.ok || (res.status >= 400 && res.status < 500)) {
      const sent = new Set(items.map((i) => `${i.gameId}:${i.failedAt}`));
      write(groupSlug, read(groupSlug).filter((i) => !sent.has(`${i.gameId}:${i.failedAt}`)));
    }
  } catch {
    // Still offline; try again later.
  } finally {
    flushing = false;
  }
}
