// Photo IDs refer to immutable uploads. Keep displaying the same thumbnail
// between polls, but refresh expiring URLs and any change of origin or path.
export function mergePreviews(previous, incoming, now = Date.now()) {
  const known = new Map(
    (previous || []).flatMap((group) => group.photos.map((photo) => [photo.photoId, photo])),
  );
  return incoming.map((group) => ({
    ...group,
    photos: group.photos.map((photo) => {
      const old = known.get(photo.photoId);
      if (!photo.previewUrl) return photo;
      const sameImage = old?.previewUrl?.split("?")[0] === photo.previewUrl.split("?")[0];
      const keep = sameImage && old.refreshAt > now;
      return {
        ...photo,
        previewUrl: keep ? old.previewUrl : photo.previewUrl,
        refreshAt: keep ? old.refreshAt : now + 180_000,
      };
    }),
  }));
}
