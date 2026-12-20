import { demoDownload } from "./demo";
import { bundle, mediaFile, motionJpeg, readLiveParts } from "./media";
import { api, uploadToPresignedUrl } from "../api/client";

export async function uploadShot(partyId, job) {
  // Finish the video first so a displayed still always has a downloadable pair.
  for (const { file, ...pair } of job) {
    const contentType = file.type || "application/octet-stream";
    const { uploadUrl } = await api
      .presignPhoto(partyId, { filename: file.name, contentType, ...pair })
      .catch((err) => {
        throw new Error("Couldn’t get the upload URL. " + err.message);
      });
    await uploadToPresignedUrl(uploadUrl, file, contentType);
  }
}

export function saveBlob(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

async function getBlob(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Couldn’t retrieve this photo. Please try again.");
  return res.blob();
}

export async function liveParts(partyId, photo) {
  if (photo.local) {
    const [still, video] = await Promise.all([getBlob(photo.previewUrl), getBlob(photo.motionUrl)]);
    return { still: mediaFile(still, photo.filename), video: mediaFile(video, photo.motionName) };
  }
  const { downloadUrl, kind } = await api.downloadPhoto(partyId, photo.photoId, { pair: true });
  if (kind !== "live_photo_pair")
    throw new Error("The motion file is missing. Choose Still only to save the photo.");
  return readLiveParts(await getBlob(downloadUrl));
}

async function stillFile(partyId, photo, quality) {
  const original = quality === "original" || !photo.previewUrl;
  if (photo.local) {
    const data = await demoDownload(photo, quality);
    return mediaFile(data, original ? photo.filename : photo.filename.replace(/\.[^.]+$/, "") + ".jpg");
  }
  const { downloadUrl } = await api.downloadPhoto(partyId, photo.photoId, {
    format: original ? "original" : "jpeg",
    quality: original ? "original" : quality,
  });
  const name = original ? decodeURIComponent(new URL(downloadUrl).pathname.split("/").pop()) : "photo.jpg";
  return mediaFile(await getBlob(downloadUrl), name);
}

// Prepare actual media files for the OS. ZIP packaging happens only when
// the user explicitly downloads multiple files.
export async function preparePhotos(partyId, photos, quality, mode, progress) {
  const files = [];
  for (const [i, photo] of photos.entries()) {
    progress(i + 1);
    const parts = photo.isLivePhoto && mode !== "still" ? await liveParts(partyId, photo) : null;
    const prefix = photos.length > 1 ? String(i + 1).padStart(3, "0") + "-" : "";
    const add = (file) => files.push(prefix ? mediaFile(file, prefix + file.name) : file);
    if (parts && mode === "video") {
      add(parts.video);
      continue;
    }
    const still = parts && quality === "original" ? parts.still : await stillFile(partyId, photo, quality);
    if (parts && mode === "motion") {
      const name = parts.still.name.replace(/\.[^.]+$/, "") + ".MP.jpg";
      const { motionVideo } = await import("./motionVideo.js");
      const clip = await motionVideo(parts.video);
      add(mediaFile(await motionJpeg(still, clip), name));
    } else {
      add(still);
      if (parts) add(parts.video);
    }
  }
  return files;
}

export async function downloadFiles(files, photoCount) {
  if (files.length === 1) return saveBlob(files[0], files[0].name);
  saveBlob(await bundle(files), photoCount === 1 ? "live-photo.zip" : "party-photos.zip");
}
