// Each nested set is a hand-picked example for the similar-shot review flow.
const groups = [
  ["friends7"],
  ["disco"],
  ["party1", "party2"],
  ["friends2", "friends13"],
  ["party18"],
  ["friends1"],
  ["party5", "party13"],
  ["party19"],
  ["friends3", "friends14"],
  ["party15"],
  ["friends17"],
  ["party3", "party6", "party11"],
  ["friends5", "party14"],
  ["friends10"],
  ["friends6"],
  ["friends11"],
  ["friends15"],
  ["party10"],
  ["friends19"],
  ["friends9"],
  ["friends18"],
];
export const demoClusters = groups.map((ids) => ({
  clusterId: ids[0],
  photos: ids.map((photoId) => ({
    photoId,
    previewUrl: "/demo/" + photoId + ".jpg",
    local: true,
    ...(photoId === "disco" && {
      isLivePhoto: true,
      sample: true,
      motionUrl: "/demo/disco.mov",
      motionName: "disco.mov",
    }),
    filename: photoId + ".jpg",
  })),
}));

export async function demoDownload(photo, quality) {
  const response = await fetch(photo.previewUrl);
  if (!response.ok) throw new Error("Couldn’t read this photo.");
  const blob = await response.blob();
  if (quality === "original") return blob;
  const bitmap = await createImageBitmap(blob);
  const limit = quality === "web" ? 1080 : 2048;
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error("Couldn't convert this photo."))),
      "image/jpeg",
      quality === "web" ? 0.68 : 0.92,
    ),
  );
}
