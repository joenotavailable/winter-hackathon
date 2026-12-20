// No Cognito here on purpose -- matches the backend's own choice. A guest
// gets a stable anonymous id the first time they load any party page; a
// host gets a per-party secret handed back once at creation time.

const GUEST_KEY = "party_guest_id";

export function getGuestId() {
  let id = localStorage.getItem(GUEST_KEY);
  if (!id) {
    id =
      crypto.randomUUID?.() ??
      Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
    localStorage.setItem(GUEST_KEY, id);
  }
  return id;
}

export function getHostSecret(partyId) {
  return localStorage.getItem(`party_host_secret_${partyId}`);
}

export function setHostSecret(partyId, secret) {
  localStorage.setItem(`party_host_secret_${partyId}`, secret);
}

export function isHost(partyId) {
  return Boolean(getHostSecret(partyId));
}

export function hostedPartyIds() {
  const prefix = "party_host_secret_";
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));
}

// No inbox service exists. A successful visit via an invite or direct album
// link is the first time this browser knows the guest received the event.
const INVITE_PREFIX = "confetti:invited:";
export function rememberInvite(id) {
  if (id && !isHost(id)) localStorage.setItem(INVITE_PREFIX + id, "1");
}

export function receivedPartyIds() {
  // Include replies and album picks from before the invite index was added.
  const ids = new Set();
  for (const key of Object.keys(localStorage)) {
    const prefix = [INVITE_PREFIX, "rsvp_", "picks_"].find((prefix) => key.startsWith(prefix));
    if (!prefix) continue;
    const id = key.slice(prefix.length);
    if (/^[A-Za-z0-9_-]+$/.test(id) && !isHost(id)) ids.add(id);
  }
  return [...ids];
}
