// Sharing needs individual files. Only explicit ZIP downloads use the worker.
export function serverZipSelection(photos, quality, mode) {
  if (
    !photos.length ||
    photos.some((photo) => photo.local) ||
    mode === "motion"
  )
    return null;
  const zip = photos.length > 1 || (photos[0].isLivePhoto && mode === "pair");
  return zip
    ? { photoIds: photos.map((photo) => photo.photoId), quality, mode }
    : null;
}
