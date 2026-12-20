// A picker may return only the still. Pair only unambiguous exported siblings.
export function planUploads(files) {
  const groups = new Map();
  for (const file of files) {
    const stem = file.name.replace(/\.[^.]+$/, "").toLowerCase();
    if (!groups.has(stem)) groups.set(stem, []);
    groups.get(stem).push(file);
  }
  const jobs = [];
  for (const group of groups.values()) {
    const videos = group.filter((f) => /\.mov$/i.test(f.name));
    const stills = group.filter((f) => !videos.includes(f));
    if (
      videos.length &&
      (videos.length !== 1 || stills.length !== 1 || !/\.(heic|heif|jpe?g)$/i.test(stills[0].name))
    ) {
      throw new Error(
        "Select one matching HEIC or JPEG for each MOV, with the same filename before the extension.",
      );
    }
    if (videos.length) {
      const assetId = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
      jobs.push([
        { file: videos[0], assetId, livePhotoRole: "video" },
        { file: stills[0], assetId, livePhotoRole: "image" },
      ]);
    } else {
      stills.forEach((file) => jobs.push([{ file }]));
    }
  }
  return jobs;
}

// One job per shot. The MOV and still in each Live Photo are uploaded in order.
export async function uploadBatch(jobs, send, progress) {
  let next = 0,
    finished = 0;
  const failures = [];
  async function worker() {
    while (next < jobs.length) {
      const job = jobs[next++];
      try {
        await send(job);
      } catch (err) {
        failures.push({ job, message: err.message });
      }
      progress(++finished, jobs.length, failures.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, worker));
  return failures;
}

export function uploadError(status, body) {
  // Report the S3 error code only. The full XML can contain signed request data.
  const code = body.match(/<Code>([A-Za-z0-9._-]{1,80})<\/Code>/)?.[1];
  return "S3 upload failed (HTTP " + status + (code ? " · " + code : "") + ").";
}
