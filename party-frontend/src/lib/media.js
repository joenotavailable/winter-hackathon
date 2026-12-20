import { unzipSync, zipSync } from "fflate";

const mime = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  heic: "image/heic",
  heif: "image/heif",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  mov: "video/quicktime",
  mp4: "video/mp4",
};

export function mediaFile(data, filename) {
  const name = filename.replace(/[/\\]/g, "_");
  // Some original S3 objects were uploaded as application/octet-stream.
  const type = mime[name.split(".").pop().toLowerCase()] || data.type || "application/octet-stream";
  return new File([data], name, { type });
}

export async function readLiveParts(blob) {
  // The service writes an uncompressed ZIP containing exactly the two originals.
  const entries = Object.entries(
    unzipSync(new Uint8Array(await blob.arrayBuffer()), {
      filter: (entry) => entry.compression === 0 && /\.(mov|heif|heic|jpe?g)$/i.test(entry.name),
    }),
  );
  const files = entries.map(([name, bytes]) => mediaFile(bytes, name));
  const still = files.find((f) => f.type.startsWith("image/"));
  const video = files.find((f) => f.type === "video/quicktime");
  if (!still || !video || files.length !== 2)
    throw new Error("This Live Photo needs one original still and its matching MOV.");
  return { still, video };
}

export async function bundle(files) {
  const entries = Object.create(null);
  for (const file of files) entries[file.name] = new Uint8Array(await file.arrayBuffer());
  return new Blob([zipSync(entries, { level: 0 })], { type: "application/zip" });
}

// https://developer.android.com/media/platform/motion-photo-format
// Input is a freshly encoded JPEG without XMP. Put the XMP in APP1 after
// JFIF (if present), then append the complete MP4, whose length indexes it.
export async function motionJpeg(jpeg, video) {
  const head = new Uint8Array(await jpeg.slice(0, 6).arrayBuffer());
  const tail = new Uint8Array(await jpeg.slice(-2).arrayBuffer());
  if (
    head[0] !== 255 ||
    head[1] !== 216 ||
    tail[0] !== 255 ||
    tail[1] !== 217 ||
    !video.size ||
    video.type !== "video/mp4"
  )
    throw new Error("Motion export needs a complete JPEG and video.");
  const start = head[2] === 255 && head[3] === 224 ? 4 + head[4] * 256 + head[5] : 2;
  if (start >= jpeg.size - 2) throw new Error("Invalid JPEG header.");
  const xmp = new TextEncoder().encode(`http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about=""
 xmlns:Camera="http://ns.google.com/photos/1.0/camera/"
 xmlns:Container="http://ns.google.com/photos/1.0/container/"
 xmlns:Item="http://ns.google.com/photos/1.0/container/item/"
 Camera:MotionPhoto="1" Camera:MotionPhotoVersion="1" Camera:MotionPhotoPresentationTimestampUs="-1">
 <Container:Directory><rdf:Seq>
  <rdf:li rdf:parseType="Resource"><Container:Item Item:Mime="image/jpeg" Item:Semantic="Primary" Item:Padding="0"/></rdf:li>
  <rdf:li rdf:parseType="Resource"><Container:Item Item:Mime="video/mp4" Item:Semantic="MotionPhoto" Item:Length="${video.size}"/></rdf:li>
 </rdf:Seq></Container:Directory>
</rdf:Description>
</rdf:RDF></x:xmpmeta>`);
  const length = xmp.length + 2;
  const marker = new Uint8Array([255, 225, length >> 8, length & 255]);
  return new Blob([jpeg.slice(0, start), marker, xmp, jpeg.slice(start), video], { type: "image/jpeg" });
}

export function canShareFiles(files, device = navigator) {
  try {
    return !!(files.length && device.share && device.canShare?.({ files }));
  } catch {
    return false;
  }
}

// iPads requesting desktop sites identify as Macs but still use the iOS
// touch callout for saving an image to Photos.
export function isAppleTouchDevice(device = navigator) {
  return (
    /iPhone|iPad|iPod/.test(device.userAgent) || (device.platform === "MacIntel" && device.maxTouchPoints > 1)
  );
}

// Safari chooses activities from the types of ALL items in the request.
// Pass just image files, without a caption, album URL, archive or video.
export function canSharePhotoBatch(files, device = navigator) {
  return (
    files.length > 1 && files.every((file) => file.type.startsWith("image/")) && canShareFiles(files, device)
  );
}

export function sharePhotoBatch(files, device = navigator) {
  if (!canSharePhotoBatch(files, device)) throw new Error("Batch image sharing is unavailable.");
  // Must run synchronously within the button's tap, after file preparation.
  return device.share({ files });
}

// Route by the selection, not by Safari's API availability. A browser
// without Web Share still needs a batch screen and an accurate explanation.
export function saveFlow(photos, mode) {
  if (photos.length === 1) return "single";
  return mode === "still" || photos.every((photo) => !photo.isLivePhoto) ? "batch" : "media";
}

export function batchProblem(files, device = navigator, secure = window.isSecureContext) {
  if (!secure) return "Batch saving needs a secure connection. Open the HTTPS site in Safari.";
  if (!device.share || !device.canShare)
    return "This browser doesn’t support file sharing. Open the album in Safari to share multiple photos.";
  if (!canSharePhotoBatch(files, device))
    return "This selection can’t be shared together. Try a smaller selection or choose High quality for JPEGs.";
  return "";
}
