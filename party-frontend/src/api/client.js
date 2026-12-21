import { uploadError } from "../lib/uploads";
import { getGuestId, getHostSecret } from "../lib/identity";

const BASE = import.meta.env.DEV ? "/api" : import.meta.env.VITE_API_URL;
const getCache = new Map();
const getPending = new Map();
const GET_CACHE_MS = 15_000;

function invalidateParty(partyId) {
  if (!partyId) return;
  getCache.delete(`/parties/${partyId}`);
  getCache.delete(`/parties/${partyId}/photos`);
}

async function request(
  path,
  { method = "GET", body, partyId, needsHostSecret = false, signal } = {},
) {
  if (!import.meta.env.VITE_API_URL)
    throw new Error("Set VITE_API_URL in .env and restart Vite to connect the party service.");
  const headers = { "Content-Type": "application/json", "X-Guest-Id": getGuestId() };

  if (needsHostSecret) {
    const secret = getHostSecret(partyId);
    if (!secret) {
      throw new Error("No host secret stored for this party in this browser.");
    }
    headers["X-Host-Secret"] = secret;
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const data = await res.json().catch(() => null);
  if (!data) throw new Error("Unable to reach the party service. Please try again.");
  if (!res.ok) {
    throw new Error(data.error || `Request failed: ${res.status}`);
  }
  return data;
}

function cachedGet(path, { refresh = false } = {}) {
  const cached = getCache.get(path);
  if (!refresh && cached) {
    if (Date.now() - cached.at < GET_CACHE_MS) return Promise.resolve(cached.data);
    // Keep the last result available during navigation and refresh it quietly.
    if (!getPending.has(path)) {
      const pending = request(path)
        .then((data) => {
          getCache.set(path, { data, at: Date.now() });
          return data;
        })
        .finally(() => getPending.delete(path));
      getPending.set(path, pending);
      pending.catch(() => {});
    }
    return Promise.resolve(cached.data);
  }
  if (getPending.has(path)) return getPending.get(path);
  const pending = request(path)
    .then((data) => {
      getCache.set(path, { data, at: Date.now() });
      return data;
    })
    .finally(() => getPending.delete(path));
  getPending.set(path, pending);
  return pending;
}

// Mirrors the backend's API surface 1:1 -- see image-dump-service/README.md
export const api = {
  createParty: (payload) => request("/parties", { method: "POST", body: payload }),
  getParty: (partyId, options) => cachedGet(`/parties/${partyId}`, options),
  updateParty: async (partyId, payload) => {
    const result = await request(`/parties/${partyId}`, {
      method: "PUT",
      body: payload,
      partyId,
      needsHostSecret: true,
    });
    invalidateParty(partyId);
    return result;
  },

  rsvp: async (partyId, payload) => {
    const result = await request(`/parties/${partyId}/rsvp`, { method: "POST", body: payload });
    getCache.delete(`/parties/${partyId}`);
    return result;
  },
  listRsvp: (partyId) => request(`/parties/${partyId}/rsvp`, { partyId, needsHostSecret: true }),

  presignPhoto: (partyId, payload) =>
    request(`/parties/${partyId}/photos/presign`, { method: "POST", body: payload }),
  listPhotos: async (partyId, options) => {
    const path = `/parties/${partyId}/photos`;
    const cached = getCache.get(path);
    // Don't replay expired image credentials after a long navigation gap.
    const data = await cachedGet(
      path,
      cached && Date.now() - cached.at >= GET_CACHE_MS ? { refresh: true } : options,
    );
    return { ...data, fetchedAt: getCache.get(path)?.at };
  },
  swipePhoto: (partyId, photoId, action) =>
    request(`/parties/${partyId}/photos/${photoId}/swipe`, { method: "POST", body: { action } }),
  downloadPhoto: (partyId, photoId, { format = "original", quality = "original", pair = false } = {}) =>
    request(
      `/parties/${partyId}/photos/${photoId}/download?format=${format}&quality=${quality}&pair=${pair}`,
    ),
  createExport: (partyId, selection, signal) =>
    request(`/parties/${partyId}/exports`, { method: "POST", body: selection, signal }),
  getExport: (partyId, exportId, signal) =>
    request(`/parties/${partyId}/exports/${exportId}`, { signal }),

  presignCollage: (partyId) =>
    request(`/parties/${partyId}/collage/presign`, { method: "POST", partyId, needsHostSecret: true }),
  recordCollage: (partyId, payload) =>
    request(`/parties/${partyId}/collage`, { method: "POST", body: payload, partyId, needsHostSecret: true }),
  listCollages: (partyId) => request(`/parties/${partyId}/collage`),
};

// Direct browser -> S3 PUT using a presigned url. Never goes through the API.
export async function uploadToPresignedUrl(uploadUrl, fileOrBlob, contentType) {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType || fileOrBlob.type || "application/octet-stream" },
    body: fileOrBlob,
  }).catch(() => {
    throw new Error("The browser couldn’t reach S3. Check the network or bucket CORS settings.");
  });
  if (!res.ok) throw new Error(uploadError(res.status, await res.text().catch(() => "")));
}
