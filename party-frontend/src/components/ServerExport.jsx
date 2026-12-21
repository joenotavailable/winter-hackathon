import { useEffect, useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { api } from "../api/client";
import { ErrorMessage } from "./UI";

export default function ServerExport({ partyId, selection, back }) {
  const [job, setJob] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let exportId;
    setJob(null);
    setError("");
    async function poll() {
      try {
        const result = exportId
          ? await api.getExport(partyId, exportId, controller.signal)
          : await api.createExport(partyId, selection, controller.signal);
        if (controller.signal.aborted) return;
        exportId = result.exportId;
        if (result.status === "failed" || result.status === "expired")
          throw new Error(
            result.error || "Couldn’t prepare this ZIP. Please try again.",
          );
        setJob(result);
        // Keep the signed link fresh while the ready screen is open.
        const delay =
          result.status === "ready"
            ? Math.max(
                1000,
                Math.min(
                  60000,
                  (result.downloadExpiresAt * 1000 - Date.now()) / 2,
                ),
              )
            : 2000;
        timer = setTimeout(poll, delay);
      } catch (err) {
        if (!controller.signal.aborted) {
          setJob(null);
          setError(err.message);
        }
      }
    }
    poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [partyId, selection, attempt]);

  const ready = job?.status === "ready";
  return (
    <>
      <button className="back-options" onClick={back}>
        <ArrowLeft /> Save options
      </button>
      <h2>
        {ready
          ? "Your ZIP is ready"
          : error
            ? "Couldn’t prepare ZIP"
            : "Preparing your ZIP"}
      </h2>
      <ErrorMessage>{error}</ErrorMessage>
      {!error && (
        <p role="status" className="save-help">
          {ready
            ? `${job.total} photos · ${(job.bytes / 1e6).toFixed(1)} MB`
            : job?.status === "processing"
              ? `Preparing ${job.completed} of ${job.total} photos…`
              : "Your export is queued. It will start shortly…"}
        </p>
      )}
      {ready ? (
        <a className="button primary" href={job.downloadUrl}>
          <Download /> Download ZIP
        </a>
      ) : error ? (
        <button
          className="primary"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Try again
        </button>
      ) : (
        <progress
          className="export-progress"
          aria-label="Preparing ZIP"
          max={job?.total || selection.photoIds.length}
          value={job?.status === "processing" ? job.completed : undefined}
        />
      )}
      <small>
        {ready
          ? "Download the ZIP to your device, then extract it to open the photos."
          : "You can close this window while the ZIP is prepared. Choose the same photos and download options to return to it."}
      </small>
    </>
  );
}
