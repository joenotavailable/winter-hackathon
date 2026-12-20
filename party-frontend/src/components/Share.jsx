import { useState } from "react";
import { Link2, Check, Copy, Share2 } from "lucide-react";
import { Dialog } from "./UI";

export default function Share({ path, label, disabled, initialOpen = false, onClose }) {
  const [open, setOpen] = useState(initialOpen);
  const [message, setMessage] = useState("");
  const url = window.location.origin + path;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Copied");
    } catch {
      setMessage("Select the link above to copy it manually.");
    }
  }
  return (
    <>
      <button
        type="button"
        className="secondary"
        disabled={disabled}
        onClick={() => {
          setMessage("");
          setOpen(true);
        }}
      >
        <Link2 />
        {label}
      </button>
      {open && (
        <Dialog
          title={label}
          close={() => {
            setOpen(false);
            onClose?.();
          }}
        >
          <div className="stack">
            <h2>{label}</h2>
            <p>
              Anyone with this link can view the invite, RSVP, upload photos and download the shared album.
            </p>
            <label>
              Guest link
              <span className="input">
                <input readOnly value={url} onFocus={(e) => e.target.select()} />
              </span>
            </label>
            {navigator.share && (
              <button
                className="button"
                type="button"
                onClick={async () => {
                  try {
                    await navigator.share({ url });
                  } catch (err) {
                    if (err.name !== "AbortError")
                      setMessage("Sharing is unavailable. Copy the guest link below.");
                  }
                }}
              >
                <Share2 />
                Share link
              </button>
            )}
            <button type="button" className="primary" onClick={copy}>
              {message === "Copied" ? (
                <>
                  <Check />
                  Copied
                </>
              ) : (
                <>
                  <Copy />
                  Copy link
                </>
              )}
            </button>
            {message && message !== "Copied" && <p>{message}</p>}
          </div>
        </Dialog>
      )}
    </>
  );
}
