import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, X } from "lucide-react";

export function Dialog({ title, children, close, busy, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="dialog-content">
        <button
          className="icon-button close"
          disabled={busy}
          type="button"
          onClick={close}
          aria-label="Close"
        >
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}

export function ErrorMessage({ children }) {
  if (!children) return null;
  return (
    <p className="error" role="alert">
      {children}
    </p>
  );
}

export function Loading({ error }) {
  return (
    <div className="empty" role="status">
      {error ? (
        <>
          <h2>Couldn’t open this page</h2>
          <p>{error}</p>
          <Link className="button" to="/">
            Go home <ArrowRight />
          </Link>
        </>
      ) : (
        "Loading…"
      )}
    </div>
  );
}

export function formatDate(date, options = { weekday: "short", month: "short", day: "numeric" }) {
  return date ? new Date(date).toLocaleDateString("en-US", options) : "";
}

export function formatTime(date) {
  return date ? new Date(date).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
}
