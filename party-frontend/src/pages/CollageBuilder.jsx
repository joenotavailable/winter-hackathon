import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Camera, Download, Grid2X2, Grid3X3, Plus } from "lucide-react";
import { api, uploadToPresignedUrl } from "../api/client";
import { isHost } from "../lib/identity";
import { saveBlob } from "../lib/photos";
import { ErrorMessage } from "../components/UI";

async function renderGrid(slots, n) {
  const canvas = document.createElement("canvas");
  const size = 1800;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, size, size);
  await Promise.all(
    slots.map(async (photo, i) => {
      if (!photo) return;
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.src = photo.previewUrl;
      await image.decode();
      const edge = Math.min(image.width, image.height);
      const tile = size / n;
      ctx.drawImage(
        image,
        (image.width - edge) / 2,
        (image.height - edge) / 2,
        edge,
        edge,
        (i % n) * tile + 8,
        Math.floor(i / n) * tile + 8,
        tile - 16,
        tile - 16,
      );
    }),
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not export this collage.")))),
  );
}

export default function CollageBuilder() {
  const { partyId } = useParams();
  const [n, setN] = useState(2);
  const [photos, setPhotos] = useState([]);
  const [collages, setCollages] = useState([]);
  const [active, setActive] = useState(0);
  const [slots, setSlots] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const picks = new Set(JSON.parse(localStorage.getItem("picks_" + partyId) || "[]"));
    const fail = (err) => setError(err.message);
    api
      .listPhotos(partyId)
      .then((r) =>
        setPhotos(
          r.clusters
            .flatMap((c) => c.photos)
            .filter((p) => p.previewUrl && (picks.has(p.photoId) || p.status === "KEPT")),
        ),
      )
      .catch(fail);
    api
      .listCollages(partyId)
      .then((r) => setCollages(r.collages))
      .catch(fail);
  }, [partyId]);
  function put(photo, index) {
    const next = slots.slice();
    next[index] = photo;
    setSlots(next);
    setActive((index + 1) % (n * n));
  }
  async function exportImage(publish) {
    setBusy(true);
    setError("");
    try {
      const blob = await renderGrid(slots, n);
      if (!publish) return saveBlob(blob, "collage.png");
      const { collageId, uploadUrl } = await api.presignCollage(partyId);
      await uploadToPresignedUrl(uploadUrl, blob, "image/png");
      const slotAssignments = slots.flatMap((photo, index) =>
        photo ? [{ slotId: "slot-" + (index + 1), photoId: photo.photoId }] : [],
      );
      await api.recordCollage(partyId, { collageId, templateId: `grid-${n}x${n}`, slotAssignments });
      setCollages((await api.listCollages(partyId)).collages);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page">
      <div className="split collage">
        <div className="stack">
          <h1>Make a collage</h1>
          <div className="choices">
            {[2, 3].map((x) => (
              <button
                key={x}
                aria-pressed={x === n}
                onClick={() => {
                  setN(x);
                  setSlots(slots.slice(0, x * x));
                  setActive(0);
                }}
              >
                {x === 2 ? <Grid2X2 /> : <Grid3X3 />}
                {x} × {x}
              </button>
            ))}
          </div>
          <h3>My picks</h3>
          {photos.length ? (
            <>
              <p>Drag a photo into place or tap a square, then a photo.</p>
              <div className="thumbs">
                {photos.map((p, i) => (
                  <button key={p.photoId} onClick={() => put(p, active)}>
                    <img
                      src={p.previewUrl}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("photo", p.photoId)}
                      alt={`Photo ${i + 1}`}
                    />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <Link className="secondary" to={`/p/${partyId}/gallery`}>
              <Camera />
              Pick photos in the photo dump
            </Link>
          )}
          <div className="actions">
            <button
              className="secondary"
              onClick={() => exportImage(false)}
              disabled={!slots.some(Boolean) || busy}
            >
              <Download />
              PNG
            </button>
            {isHost(partyId) && (
              <button
                className="button"
                disabled={busy || !slots.some(Boolean)}
                onClick={() => exportImage(true)}
              >
                Share collage
              </button>
            )}
            {slots[active] && <button onClick={() => put(null, active)}>Remove</button>}
          </div>
          <ErrorMessage>{error}</ErrorMessage>
        </div>
        <div className="grid" style={{ gridTemplateColumns: `repeat(${n},1fr)` }}>
          {Array.from({ length: n * n }, (_, i) => (
            <button
              key={i}
              aria-label={`Square ${i + 1}`}
              aria-pressed={i === active}
              onClick={() => setActive(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const photo = photos.find((p) => p.photoId === e.dataTransfer.getData("photo"));
                if (photo) put(photo, i);
              }}
            >
              {slots[i] ? <img alt="" src={slots[i].previewUrl} /> : <Plus />}
            </button>
          ))}
        </div>
      </div>
      {!!collages.length && (
        <>
          <h2>Shared collages</h2>
          <div className="photos">
            {collages.map((c) => (
              <a key={c.collageId} href={c.imageUrl} target="_blank" rel="noreferrer">
                <img alt="Shared collage" src={c.imageUrl} />
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
