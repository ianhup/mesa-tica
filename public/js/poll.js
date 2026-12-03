// The 2-second loop the board and menu admin share (004 research R11, 002 research R9).
// Asks url now, then 2 s after each answer ends. An answer that fails or takes over 5 s is stale.
const POLL_MS = 2000;
const TIMEOUT_MS = 5000;

export function poll(url, { onData, onStale = () => {}, onSignedOut }) {
  let stopped = false;
  let timer = null;
  const ask = async () => {
    let body = null;
    let signedOut = false;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.status === 401) signedOut = true;
      else if (res.ok) body = await res.json();
    } catch {
      body = null;
    }
    if (stopped) return; // stopped while the answer was on its way: dropped
    if (signedOut) {
      stopped = true;
      return onSignedOut();
    }
    if (body) onData(body);
    else onStale();
    if (!stopped) timer = setTimeout(ask, POLL_MS);
  };
  ask();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
