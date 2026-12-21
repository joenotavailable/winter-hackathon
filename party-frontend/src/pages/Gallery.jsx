import { mergePreviews } from "../lib/galleryRefresh";
import { useExpired, expiryText } from "../lib/expiry";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Images,
  Camera,
  Heart,
  Check,
  Upload,
  Download,
  GalleryHorizontalEnd,
  Layers,
  Aperture,
} from "lucide-react";
import { rememberInvite } from "../lib/identity";
import { api } from "../api/client";
import { isAppleTouchDevice } from "../lib/media";
import { planUploads, uploadBatch } from "../lib/uploads";
import { uploadShot } from "../lib/photos";
import { ErrorMessage, Loading } from "../components/UI";
import SwipeDeck from "../components/SwipeDeck";
import { DownloadDialog } from "../components/SavePhotos";
import { PhotoViewer } from "../components/PhotoDialogs";
import { demoClusters } from "../lib/demo";
import "./gallery.css";
import Share from "../components/Share";

export default function Gallery({ demo = false }) {
  const { partyId } = useParams();
  const appleTouch = isAppleTouchDevice();
  const storageKey = demo ? "confetti:demo:picks" : "picks_" + partyId;
  const localURLs = useRef([]);
  const records = demo ? demoClusters : null;
  const input = useRef(null);
  const [party, setParty] = useState(demo ? { title: "Midnight Bash" } : null);
  const expired = useExpired(party?.photoExpiresAt);
  const [clusters, setClusters] = useState(records);
  const [picked, setPicked] = useState(() => new Set(JSON.parse(localStorage.getItem(storageKey) || "[]")));
  const [tab, setTab] = useState("All photos");
  const [viewer, setViewer] = useState(() => {
    if (!demo) return null;
    const params = new URLSearchParams(location.search);
    const photos = demoClusters.flatMap((group) => group.photos);
    if (params.has("live")) return { photos, start: photos.findIndex((p) => p.sample) };
    return params.has("swipe") ? { photos, start: 0, reviewing: true } : null;
  });
  const [download, setDownload] = useState(null);
  const [failedFiles, setFailedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (demo)
      return () => {
        localURLs.current.forEach((url) => URL.revokeObjectURL(url));
        localURLs.current = [];
      };
    let active = true,
      timer;
    let cutoff;
    async function poll() {
      if (cutoff && Date.now() >= cutoff) return;
      try {
        const data = await api.listPhotos(partyId, { refresh: true });
        if (active) {
          if (data.photoExpiresAt) cutoff = Number(data.photoExpiresAt) * 1000;
          setClusters((previous) => mergePreviews(previous, data.clusters || []));
          if (data.photoExpiresAt)
            setParty((prev) =>
              prev.photoExpiresAt === data.photoExpiresAt
                ? prev
                : { ...prev, photoExpiresAt: data.photoExpiresAt },
            );
          setLoadError("");
        }
      } catch (err) {
        if (active) setLoadError(err.message);
      }
      if (active) timer = setTimeout(poll, 5000);
    }
    Promise.allSettled([api.getParty(partyId), api.listPhotos(partyId)]).then(
      ([partyResult, photosResult]) => {
        if (!active) return;
        if (partyResult.status === "fulfilled") {
          const data = partyResult.value;
          rememberInvite(partyId);
          if (data.photoExpiresAt) cutoff = Number(data.photoExpiresAt) * 1000;
          setParty(data);
          if (!data.photoExpiresAt || Number(data.photoExpiresAt) * 1000 > Date.now())
            timer = setTimeout(poll, 5000);
        } else {
          setLoadError(partyResult.reason.message);
        }
        if (photosResult.status === "fulfilled") {
          setClusters(mergePreviews([], photosResult.value.clusters || [], photosResult.value.fetchedAt));
        } else if (partyResult.status === "fulfilled") {
          setLoadError(photosResult.reason.message);
        }
      },
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [partyId, demo]);

  async function upload(files) {
    if (!files.length || uploading) return;
    setUploading(true);
    setFailedFiles([]);
    setError("");
    setMessage("");
    try {
      if (demo) {
        const additions = [];
        const jobs = planUploads(files);
        for (const job of jobs) {
          const { file } = job.at(-1);
          const previewUrl = URL.createObjectURL(file);
          const img = new Image();
          img.src = previewUrl;
          try {
            await img.decode();
          } catch {
            URL.revokeObjectURL(previewUrl);
            continue;
          }
          localURLs.current.push(previewUrl);
          const motion = job.length === 2 ? job[0].file : null;
          const motionUrl = motion ? URL.createObjectURL(motion) : null;
          if (motionUrl) localURLs.current.push(motionUrl);
          additions.push({
            clusterId: previewUrl,
            photos: [
              {
                photoId: previewUrl,
                previewUrl,
                filename: file.name,
                local: true,
                isLivePhoto: !!motion,
                motionName: motion?.name,
                motionUrl,
              },
            ],
          });
        }
        if (jobs.length !== additions.length)
          setError("The demo couldn’t display one or more stills. Try a JPEG and its matching MOV.");
        if (additions.length) {
          setClusters((prev) => [...additions, ...prev]);
          setTab("All photos");
          setMessage("Added to this demo only. Your photos stay on this tab until you leave or reload.");
        }
        return;
      }
      const jobs = planUploads(files);
      setMessage(`Uploading 0 of ${jobs.length}…`);
      const failures = await uploadBatch(
        jobs,
        (job) => uploadShot(partyId, job),
        (done, total, failed) =>
          setMessage(`${done - failed} of ${total} uploaded${failed ? ` · ${failed} failed` : ""}…`),
      );
      if (failures.length) {
        setError(`${failures.length} of ${jobs.length} failed. ${failures[0].message}`);
        setFailedFiles(failures.flatMap(({ job }) => job.map((entry) => entry.file)));
      }
      setMessage(
        failures.length === jobs.length
          ? ""
          : `${jobs.length - failures.length} uploaded. New photos appear here after processing.`,
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }
  function update(next) {
    setPicked(next);
    localStorage.setItem(
      storageKey,
      JSON.stringify([...next].filter((id) => !String(id).startsWith("blob:"))),
    );
  }
  function choose(id, keep) {
    const next = new Set(picked);
    if (keep) next.add(id);
    else next.delete(id);
    update(next);
  }
  const Viewer = viewer?.reviewing ? SwipeDeck : PhotoViewer;
  if (!party) return <Loading error={loadError} />;
  if (expired)
    return (
      <div className="page empty">
        <Images />
        <h1>Photo dump expired</h1>
        <p>
          {party.title} closed on {expiryText(party.photoExpiresAt)}. Photos were available for 10 days after
          the event.
        </p>
        <Link className="button" to="/photos">
          All photo dumps
        </Link>
      </div>
    );
  const all = (clusters || []).flatMap((c) =>
    c.photos.map((p) => ({ ...p, groupSize: c.photos.length, cluster: c.clusterId })),
  );
  const picks = all.filter((p) => picked.has(p.photoId));
  const shown = tab === "My picks" ? picks : tab === "Similar" ? all.filter((p) => p.groupSize > 1) : all;
  const selected = shown.every((p) => picked.has(p.photoId));
  const review = shown.filter((p) => p.previewUrl);
  return (
    <div
      className="page gallery"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        upload([...e.dataTransfer.files]);
      }}
    >
      {!demo && (
        <Link className="all-albums" to="/photos">
          ← All photo dumps
        </Link>
      )}
      <div className="album-cover">
        <div className="album-lead">
          <div>
            <p className="eyebrow">
              {demo && <span>Demo</span>}
              {party.title} · {all.length} {all.length === 1 ? "photo" : "photos"}
            </p>
            <h1>Photo dump</h1>
            {party.photoExpiresAt && (
              <p className="album-expiry">Save your photos by {expiryText(party.photoExpiresAt)}</p>
            )}
          </div>
          <div className="actions">
            {!demo && <Share path={`/p/${partyId}/gallery`} label="Share album" />}
            <input
              hidden
              ref={input}
              type="file"
              accept="image/*,.heic,.heif,.mov"
              multiple
              onChange={(e) => {
                upload([...e.target.files]);
                e.target.value = "";
              }}
            />
            <button className="button" onClick={() => input.current.click()} disabled={uploading}>
              <Upload />
              {uploading ? "Uploading…" : "Add photos"}
            </button>
            {!!review.length && (
              <button
                className="button swipe-start"
                onClick={() => setViewer({ photos: review, start: 0, reviewing: true })}
              >
                <GalleryHorizontalEnd /> Swipe to pick
              </button>
            )}
          </div>
        </div>
        {!!all.length && (
          <div className="snaps" aria-hidden="true">
            {(demo
              ? [
                  all.find((p) => p.photoId === "friends1"),
                  all.find((p) => p.photoId === "party18"),
                  all.find((p) => p.photoId === "party1"),
                ]
              : all.filter((p) => p.previewUrl).slice(0, 3)
            ).map((p, i) => (
              <img key={i} alt="" src={p.previewUrl} />
            ))}
            <img alt="" className="seal" src="/mark.svg" />
          </div>
        )}
      </div>
      <details>
        <summary>Uploading Live Photos?</summary>
        <p>
          Choose the original HEIC or JPEG and matching MOV together from Files. Both need the same name
          before the extension. Selecting only the still loses motion. Choose Original to keep both files or
          Motion Photo JPEG for compatible viewers.
        </p>
        {demo && <p>The disco ball simulates a Live Photo. Local pairs need a browser-readable still.</p>}
      </details>
      <ErrorMessage>{loadError || error}</ErrorMessage>
      {!!failedFiles.length && (
        <button className="secondary" disabled={uploading} onClick={() => upload(failedFiles)}>
          Retry failed uploads
        </button>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {!clusters ? (
        <Loading error={loadError} />
      ) : all.length === 0 ? (
        <button className="drop empty" disabled={uploading} onClick={() => input.current.click()}>
          <span className="snapshot">
            <Camera />
          </span>
          <strong>Drop the first photos</strong>
          <span>Drag photos here or tap to upload from your device.</span>
        </button>
      ) : (
        <>
          <div className="toolbar">
            <div className="actions tabs">
              {["All photos", "Similar", "My picks"].map((name) => (
                <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                  {name}
                  {name === "My picks" ? " (" + picks.length + ")" : ""}
                </button>
              ))}
            </div>
            <div className="actions">
              {!!shown.length && (
                <button
                  onClick={() => {
                    const next = new Set(picked);
                    shown.forEach((p) => (selected ? next.delete(p.photoId) : next.add(p.photoId)));
                    update(next);
                  }}
                >
                  {selected ? "Clear selection" : "Select all"}
                </button>
              )}
              {!!shown.length && (
                <button className="secondary" onClick={() => setDownload(picks.length ? picks : shown)}>
                  <Download />
                  {appleTouch
                    ? picks.length
                      ? "Save picks"
                      : "Save all"
                    : picks.length
                      ? "Download picks"
                      : "Download all"}
                </button>
              )}
            </div>
          </div>
          {!shown.length && (
            <div className="empty">
              {tab === "Similar" ? (
                <>
                  <Layers />
                  <h2>No similar shots yet</h2>
                  <p>Similar photos from the same upload session will appear here.</p>
                </>
              ) : (
                <>
                  <Heart />
                  <h2>Pick your favorites</h2>
                  <p>Tap a heart or swipe right on a photo to save it here.</p>
                </>
              )}
            </div>
          )}
          <div className="photos">
            {shown.map((p, i) => (
              <article className="photo" key={p.photoId}>
                <button
                  className="photo-open"
                  onClick={() => setViewer({ photos: shown, start: i })}
                  aria-label={`View photo ${i + 1}`}
                >
                  {p.previewUrl ? <img src={p.previewUrl} alt="" loading="lazy" /> : "Original file"}
                </button>
                <button
                  className="icon-button heart"
                  aria-label={`Pick photo ${i + 1}`}
                  aria-pressed={picked.has(p.photoId)}
                  onClick={() => choose(p.photoId, !picked.has(p.photoId))}
                >
                  <Heart fill={picked.has(p.photoId) ? "currentColor" : "none"} />
                </button>
                {p.isLivePhoto && (
                  <button
                    className="tag live"
                    onClick={() => setViewer({ photos: shown, start: i })}
                    aria-label={p.sample ? "Open simulated Live Photo" : "Open Live Photo " + (i + 1)}
                  >
                    <Aperture /> {p.sample ? "Live demo" : "Live"}
                  </button>
                )}
                {p.groupSize > 1 && (
                  <button
                    className="tag similar"
                    onClick={() =>
                      setViewer({
                        photos: all.filter((o) => o.cluster === p.cluster),
                        start: 0,
                        reviewing: true,
                      })
                    }
                  >
                    <Layers />
                    {p.groupSize} similar
                  </button>
                )}
              </article>
            ))}
          </div>
          {!!picks.length && (
            <div className="selection">
              <span>
                <Check />
                {picks.length} picked
              </span>
              <button onClick={() => update(new Set())}>Clear</button>
              <button className="button" onClick={() => setDownload(picks)}>
                <Download /> {appleTouch ? "Save picks" : "Download"}
              </button>
            </div>
          )}
        </>
      )}
      {demo && (
        <p className="demo-note">
          Sample album · Added photos stay in this tab.{" "}
          <a href="/demo/credits.txt" target="_blank" rel="noreferrer">
            Photo credits
          </a>
        </p>
      )}
      {viewer && (
        <Viewer
          partyId={partyId}
          {...viewer}
          picked={picked}
          choose={choose}
          viewPicks={() => {
            setViewer(null);
            setTab("My picks");
          }}
          close={() => setViewer(null)}
          download={setDownload}
        />
      )}
      {download && <DownloadDialog partyId={partyId} photos={download} close={() => setDownload(null)} />}
    </div>
  );
}
