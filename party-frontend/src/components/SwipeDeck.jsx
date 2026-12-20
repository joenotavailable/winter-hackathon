import { Motion } from "./PhotoDialogs";
import { usePhotoSwipe } from "./usePhotoSwipe";
import { useEffect, useState } from "react";
import { Heart, X, Undo2, ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { Dialog } from "./UI";

export default function SwipeDeck({ partyId, photos, picked, choose, close, viewPicks }) {
  const [history, setHistory] = useState([]);
  const [outgoing, setOutgoing] = useState(null);
  const index = history.length;
  const current = photos[index];
  const { offset, reset, handlers } = usePhotoSwipe((dx) => decide(dx > 0, dx), !!current);
  const count = photos.filter((p) => picked.has(p.photoId)).length;
  function decide(keep, from = offset) {
    if (!current) return;
    reset();
    setHistory([...history, picked.has(current.photoId)]);
    setOutgoing({ current, keep, offset: from });
    choose(current.photoId, keep);
  }
  function undo() {
    if (!index) return;
    reset();
    setOutgoing(null);
    choose(photos[index - 1].photoId, history[index - 1]);
    setHistory(history.slice(0, -1));
  }
  useEffect(() => {
    function key(e) {
      if (e.repeat) return;
      if (e.key === "ArrowLeft") decide(false);
      if (e.key === "ArrowRight") decide(true);
      if (e.key === "Backspace" || e.key === "ArrowDown") {
        e.preventDefault();
        undo();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const transform = (x) => `translateX(${x}px) rotate(${x / 17}deg)`;
  return (
    <Dialog title="Swipe to pick" className="deck-dialog" close={close}>
      {current ? (
        <>
          <div className="deck-heading">
            <h2>Swipe to pick</h2>
            <span>
              <Heart />
              {count} picked
            </span>
          </div>
          <div className="deck-progress">
            <progress aria-label="Photos reviewed" max={photos.length} value={index} />
            <strong aria-live="polite">
              {index + 1} / {photos.length}
            </strong>
          </div>
          <div className="swipe-zone deck" {...handlers}>
            {photos.slice(index, index + 3).map((photo, i) => (
              <div
                className={`deck-card card-${i}`}
                key={photo.photoId}
                style={
                  i
                    ? undefined
                    : {
                        transform: transform(offset),
                        transition: offset ? "none" : "transform .18s ease-out",
                      }
                }
              >
                {!i && <img className="card-wash" alt="" src={photo.previewUrl} />}
                <img alt={i ? "" : `Party photo ${index + 1}`} src={photo.previewUrl} draggable={false} />
                {!i && Math.abs(offset) > 20 && (
                  <em className={offset > 0 ? "keep" : "skip"}>{offset > 0 ? "Keep" : "Skip"}</em>
                )}
              </div>
            ))}
            {current.isLivePhoto && <Motion key={current.photoId} partyId={partyId} photo={current} />}
            {outgoing && (
              <div
                key={"out-" + outgoing.current.photoId}
                className="deck-card leaving"
                style={{
                  "--from": transform(outgoing.offset),
                  "--to": transform(outgoing.keep ? 540 : -540),
                }}
                onAnimationEnd={() => setOutgoing(null)}
              >
                <img alt="" src={outgoing.current.previewUrl} />
              </div>
            )}
          </div>
          <div className="deck-buttons">
            <button aria-label="Skip" onClick={() => decide(false)}>
              <span>
                <X />
              </span>
              <small>
                <ArrowLeft /> Skip
              </small>
            </button>
            <button aria-label="Undo" disabled={!index} onClick={undo}>
              <span>
                <Undo2 />
              </span>
              <small>Undo</small>
            </button>
            <button aria-label="Keep" onClick={() => decide(true)}>
              <span>
                <Heart fill="currentColor" />
              </span>
              <small>
                Keep <ArrowRight />
              </small>
            </button>
          </div>
          <p>Left to skip, right to keep. Two-finger swipes work here too.</p>
        </>
      ) : (
        <div className="deck-done stack">
          <img src="/mark.svg" alt="" />
          <h2>All caught up!</h2>
          <p>
            You picked {count} of {photos.length} photos in this set.
          </p>
          {picked.size > 0 && (
            <button className="primary" onClick={viewPicks}>
              <Heart />
              View my picks
            </button>
          )}
          <button className="secondary" onClick={close}>
            Back to photos
          </button>
          <button onClick={undo}>
            <Undo2 /> Undo last swipe
          </button>
          <button
            onClick={() => {
              setHistory([]);
              setOutgoing(null);
            }}
          >
            <RotateCcw /> Review again
          </button>
        </div>
      )}
    </Dialog>
  );
}
