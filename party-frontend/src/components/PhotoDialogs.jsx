import { usePhotoSwipe } from "./usePhotoSwipe";
import { isAppleTouchDevice } from "../lib/media";
import { liveParts } from "../lib/photos";
import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Heart, Download, Play, Images } from "lucide-react";
import { Dialog } from "./UI";
export function Motion({ partyId, photo }) {
  const { motionUrl } = photo;
  const [state, setState] = useState("idle");
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (state !== "play") return;
    let active = true,
      source;
    async function play() {
      if (motionUrl) {
        setUrl(motionUrl);
        return;
      }
      const { video } = await liveParts(partyId, photo);
      if (!active) return;
      source = URL.createObjectURL(video);
      setUrl(source);
    }
    play().catch(() => {
      if (active) setState("failed");
    });
    return () => {
      active = false;
      if (source) URL.revokeObjectURL(source);
    };
  }, [state, partyId, photo, motionUrl]);
  if (state === "failed")
    return <small className="motion">Playback unavailable. Download Original to get both files.</small>;
  if (state === "play" && url)
    return (
      <video
        autoPlay
        muted
        playsInline
        src={url}
        onError={() => setState("failed")}
        onEnded={() => {
          setState("idle");
          setUrl("");
        }}
      />
    );
  return (
    <button
      className="motion"
      disabled={state === "play"}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => setState("play")}
    >
      <Play />
      {state === "play" ? "Loading…" : "Play Live"}
    </button>
  );
}

export function PhotoViewer({ partyId, photos, start, picked, choose, close, download }) {
  const [index, setIndex] = useState(start);

  const photo = photos[index];
  const selected = picked.has(photo?.photoId);
  const appleStill = isAppleTouchDevice() && !photo.isLivePhoto;
  const { offset, reset, handlers } = usePhotoSwipe((dx) => move(dx > 0 ? -1 : 1));
  function move(direction) {
    reset();
    setIndex((index + direction + photos.length) % photos.length);
  }
  return (
    <Dialog className="viewer" title="Photo viewer" close={close}>
      <div
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(-1);
          if (e.key === "ArrowRight") move(1);
        }}
      >
        <h3>
          Photo dump · {index + 1} / {photos.length}
        </h3>
        <p>
          {photo.sample
            ? "Simulated Live Photo · JPEG + MOV"
            : photo.isLivePhoto
              ? "Live Photo · Choose Original for both files."
              : appleStill
                ? "Hold the preview to save it, or use Save to Photos for full quality."
                : "Swipe to browse."}
        </p>
        <div className={appleStill ? "swipe-zone safari-preview" : "swipe-zone"} {...handlers}>
          {photo.previewUrl ? (
            <img
              src={photo.previewUrl}
              alt="Party photo"
              draggable={appleStill ? undefined : false}
              style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
            />
          ) : (
            "Original available for download"
          )}
          {photo.isLivePhoto && <Motion key={photo.photoId} partyId={partyId} photo={photo} />}
        </div>
        <div className="actions center">
          <button aria-label="Previous photo" className="icon-button" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button className="secondary" onClick={() => choose(photo.photoId, !selected)}>
            <Heart fill={selected ? "currentColor" : "none"} />
            {selected ? "Picked" : "Pick"}
          </button>
          <button
            className={appleStill ? "button photos-entry" : "button"}
            aria-label={appleStill ? "Save to Photos" : "Download photo"}
            title="Save or share photo"
            onClick={() => download([photo])}
          >
            {appleStill ? (
              <>
                <Images /> Save to Photos
              </>
            ) : (
              <>
                <Download /> <span>Save</span>
              </>
            )}
          </button>
          <button aria-label="Next photo" className="icon-button" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
      </div>
    </Dialog>
  );
}
