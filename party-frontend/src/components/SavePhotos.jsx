import { useEffect, useState } from "react";
import { Hand, ArrowLeft, ChevronLeft, ChevronRight, Download, Share2, Images } from "lucide-react";
import { preparePhotos, downloadFiles, saveBlob } from "../lib/photos";
import { canShareFiles, batchProblem, saveFlow, sharePhotoBatch, isAppleTouchDevice } from "../lib/media";
import { Dialog, ErrorMessage } from "./UI";
import "./savePhotos.css";
import { serverZipSelection } from "../lib/exports";
import ServerExport from "./ServerExport";

const formats = [
  ["original", "Original", "Full resolution"],
  ["high", "High quality", "JPEG · Up to 2048 px"],
  ["web", "Save space", "JPEG · Up to 1080 px"],
];

function FilePreview({ file }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const source = URL.createObjectURL(file);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [file]);
  if (!url) return null;
  if (failed) return <small>This browser can’t preview the file. Try a JPEG or download the original.</small>;
  if (file.type.startsWith("video/"))
    return <video controls playsInline src={url} onError={() => setFailed(true)} />;
  if (!file.type.startsWith("image/")) return <small>Download this file to open it.</small>;
  // Keep the browser's native long-press menu on this full-resolution image.
  return <img src={url} alt={file.name} onError={() => setFailed(true)} />;
}

function PhotoBatch({ files, quality, back }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const problem = batchProblem(files);
  const appleTouch = isAppleTouchDevice();
  async function share() {
    if (busy || problem) return;
    setBusy(true);
    setError("");
    try {
      await sharePhotoBatch(files);
      // Safari cannot report which action the user chose. Don't claim a save.
    } catch (err) {
      if (err.name !== "AbortError")
        setError("Safari couldn’t share this selection. Try fewer photos or choose Save space.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="back-options" onClick={back}>
        <ArrowLeft />
        Save options
      </button>
      <h2>{appleTouch ? "Save to Photos" : "Share photos"}</h2>
      <div className="batch-strip">
        {files.slice(0, 4).map((file, i) => (
          <FilePreview key={i} file={file} />
        ))}
        {files.length > 4 && <span>+{files.length - 4}</span>}
      </div>
      <div className="spread">
        <strong>{files.length} photos</strong>
        <small>
          {formats.find(([id]) => id === quality)[1]} ·{" "}
          {(files.reduce((sum, f) => sum + f.size, 0) / 1e6).toFixed(1)} MB
        </small>
      </div>
      {problem ? (
        <p className="save-help" role="status">
          {problem}
        </p>
      ) : (
        <div className="photo-instructions">
          <Images aria-hidden="true" />
          <p>
            {appleTouch ? (
              <>
                Tap <b>Share {files.length} photos</b>, then choose <b>Save {files.length} Images</b> in the
                iPhone share sheet. Scroll down if needed.
              </>
            ) : (
              "Choose a destination in your device’s share menu."
            )}
          </p>
        </div>
      )}
      <ErrorMessage>{error}</ErrorMessage>
      <button className="primary" disabled={busy || !!problem} onClick={share}>
        <Share2 />
        Share {files.length} photos
      </button>
      {appleTouch && !problem && (
        <small>iOS decides which actions appear. The website can’t select Photos on your behalf.</small>
      )}
    </>
  );
}

function ReadyFiles({ files, back, mode, quality, single }) {
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const file = files[index];
  const all = canShareFiles(files);
  const one = canShareFiles([file]);
  const video = file.type.startsWith("video/");
  const appleTouch = isAppleTouchDevice();
  const saveImage = single && appleTouch && file.type.startsWith("image/") && mode !== "motion";
  async function share(items) {
    // This call must run on the tap itself. A network wait can consume
    // Safari's transient activation. Share files only, without a URL or text.
    setError("");
    try {
      await navigator.share({ files: items });
    } catch (err) {
      if (err.name !== "AbortError")
        setError("Couldn’t open sharing. Try one file at a time or use Download.");
    }
  }
  const shareButton = all && (
    <button className={saveImage ? "secondary" : "primary"} onClick={() => share(files)}>
      <Share2 />
      {files.length > 1 ? "Share all files" : "Open share sheet"}
    </button>
  );
  return (
    <>
      <button className="back-options" onClick={back}>
        <ArrowLeft />
        Save options
      </button>
      <h2>
        {saveImage ? "Save to Photos" : files.length === 1 ? "Ready to save" : files.length + " files ready"}
      </h2>
      {saveImage ? (
        <div className="photo-instructions">
          <Hand aria-hidden="true" />
          <p>
            <strong>Touch and hold the image below.</strong> In Safari’s menu, tap <b>Save to Photos</b> or{" "}
            <b>Save Image</b>.
          </p>
        </div>
      ) : (
        <>
          {shareButton}
          <p className="save-help">
            {all || one
              ? "On iPhone, choose Save Image or Save Video if offered. "
              : window.isSecureContext
                ? "Sharing these files isn’t available in this browser. "
                : "File sharing needs HTTPS on your phone. "}
            {!video && "You can also touch and hold the photo to look for Save to Photos."}
          </p>
        </>
      )}
      <ErrorMessage>{error}</ErrorMessage>
      <div className="save-preview">
        <FilePreview file={file} key={index} />
      </div>
      <div className="spread">
        {files.length > 1 && (
          <button
            className="icon-button"
            aria-label="Previous file"
            onClick={() => setIndex((index + files.length - 1) % files.length)}
          >
            <ChevronLeft />
          </button>
        )}
        <small aria-live="polite">
          {files.length > 1 && index + 1 + " / " + files.length + " · "}
          {saveImage && formats.find(([value]) => value === quality)[1] + " · "}
          {file.name}
        </small>
        {files.length > 1 && (
          <button
            className="icon-button"
            aria-label="Next file"
            onClick={() => setIndex((index + 1) % files.length)}
          >
            <ChevronRight />
          </button>
        )}
      </div>
      {saveImage && (
        <small>
          For a specific album, open the saved image in Photos and tap <b>More (…) → Add to Album</b>.
        </small>
      )}
      {saveImage && shareButton}
      <div className="file-actions">
        {files.length > 1 && one && (
          <button className="secondary" onClick={() => share([file])}>
            <Share2 />
            Share this file
          </button>
        )}
        <button className={saveImage ? "files-link" : "secondary"} onClick={() => saveBlob(file, file.name)}>
          <Download />
          {appleTouch ? "Download to Files" : "Download file"}
        </button>
      </div>
      {mode === "motion" && (
        <small>Sharing apps can strip video. Download the file to retain its embedded motion.</small>
      )}
    </>
  );
}

export function DownloadDialog({ partyId, photos, close }) {
  const appleTouch = isAppleTouchDevice();
  const [quality, setQuality] = useState("original");
  const canShare = !!(navigator.share && navigator.canShare);
  const batch = photos.length > 1;
  const [mode, setMode] = useState(batch ? "still" : "pair");
  const [progress, setProgress] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [files, setFiles] = useState(null);
  const [serverExport, setServerExport] = useState(null);
  const live = photos.some((p) => p.isLivePhoto);
  const original = quality === "original";
  const multiple = photos.length > 1 || (live && mode === "pair");
  const photosPath = !batch && appleTouch && (!live || mode === "still");
  const imageBatch = saveFlow(photos, mode) === "batch";
  // Single stills go straight to the hold-to-save screen, even over HTTP
  // on a local network. Batch preparation always requires an explicit tap.
  const [opening, setOpening] = useState(appleTouch && !live && photos.length === 1);
  useEffect(() => {
    if (!opening) return;
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      try {
        const items = await preparePhotos(partyId, photos, "original", "still", () => {});
        if (active) setFiles(items);
      } catch {
        if (active) setError("Couldn’t load the original. Choose High quality to try a JPEG.");
      } finally {
        if (active) setOpening(false);
      }
    });
    return () => {
      active = false;
    };
  }, [opening, partyId, photos]);
  async function prepare(download) {
    if (progress) return;
    const selection = download && serverZipSelection(photos, quality, mode);
    if (selection) {
      setServerExport(selection);
      return;
    }
    setDownloading(download);
    setError("");
    try {
      const items = await preparePhotos(partyId, photos, quality, mode, setProgress);
      if (download) {
        await downloadFiles(items, photos.length);
        close();
      } else setFiles(items);
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress(0);
    }
  }
  return (
    <Dialog
      title={appleTouch ? "Save photos" : "Download photos"}
      className="save-dialog"
      close={() => {
        if (!progress) close();
      }}
      busy={!!progress}
    >
      {serverExport ? (
        <ServerExport partyId={partyId} selection={serverExport} back={() => setServerExport(null)} />
      ) : opening ? (
        <>
          <h2>Save to Photos</h2>
          <p role="status">Loading the original image…</p>
        </>
      ) : files && imageBatch ? (
        <PhotoBatch files={files} quality={quality} back={() => setFiles(null)} />
      ) : files ? (
        <ReadyFiles single={!batch} quality={quality} files={files} mode={mode} back={() => setFiles(null)} />
      ) : (
        <>
          <h2>Save {photos.length === 1 ? "photo" : photos.length + " photos"}</h2>
          <fieldset className="save-qualities" disabled={!!progress}>
            <legend>Image quality</legend>
            {formats.map(([value, name, info]) => (
              <label className="option" key={value}>
                <input
                  type="radio"
                  name="quality"
                  value={value}
                  checked={quality === value}
                  onChange={() => {
                    setQuality(value);
                    setMode(value === "original" && !batch ? "pair" : "still");
                    setError("");
                  }}
                />
                <span>{name}</span>
                <small>{info}</small>
              </label>
            ))}
          </fieldset>
          {live && (
            <div>
              <label>
                Live Photos
                <select
                  value={mode}
                  disabled={!!progress}
                  onChange={(e) => {
                    setMode(e.target.value);
                    setError("");
                  }}
                >
                  {original && <option value="pair">Original photo + video</option>}
                  <option value="still">Still only</option>
                  {original && <option value="video">Video only (MOV)</option>}
                  {!original && <option value="motion">Motion Photo JPEG</option>}
                </select>
              </label>
              <p className="save-help">
                {
                  {
                    pair: "Keep both originals. Sharing sends separate files. Apple Photos may import them separately.",
                    still: imageBatch
                      ? "Live Photos will be saved as stills. Choose photo + video to keep both originals."
                      : "Only the still image is saved. Choose another option to keep motion.",
                    video: "Save the original motion clip as a video. Regular photos stay unchanged.",
                    motion:
                      "Embeds the video in a compressed JPEG. Only the still is resized. Playback needs a compatible viewer. Apple Photos may only show the still.",
                  }[mode]
                }
              </p>
            </div>
          )}
          <ErrorMessage>{error}</ErrorMessage>
          <div className="save-actions">
            <button className="button" disabled={!!progress} onClick={() => prepare(false)}>
              {photosPath || !canShare ? <Images /> : <Share2 />}
              {progress && !downloading
                ? `Preparing ${progress} of ${photos.length}…`
                : imageBatch
                  ? `Prepare ${photos.length} photos`
                  : photosPath
                    ? "Save to Photos"
                    : canShare
                      ? "Prepare to share"
                      : "Open individually"}
            </button>
            <button className="primary secondary" disabled={!!progress} onClick={() => prepare(true)}>
              <Download />
              {progress && downloading
                ? `Preparing ${progress} of ${photos.length}…`
                : appleTouch
                  ? multiple
                    ? "Download ZIP to Files"
                    : "Download to Files"
                  : multiple
                    ? "Download ZIP"
                    : "Download"}
            </button>
          </div>
          <small>
            {imageBatch
              ? !window.isSecureContext
                ? "Open the HTTPS site to enable batch sharing."
                : "Share the selection together, then confirm in the share sheet."
              : photosPath
                ? "Touch and hold the image on the next screen to save it to Photos."
                : canShare
                  ? "Share files directly without a ZIP."
                  : "Open individual files to save without a ZIP."}{" "}
            {photos.length > 1 && "For large albums, choose smaller batches."}
          </small>
        </>
      )}
    </Dialog>
  );
}
