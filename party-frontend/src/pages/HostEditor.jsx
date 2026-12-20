import { useEffect, useState } from "react";
import { useParams, Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowUpRight, Palette, Check, Images } from "lucide-react";
import { api } from "../api/client";
import { isHost } from "../lib/identity";
import { Preview, Details, detailsFromParty, partyPayload } from "../components/Invite";
import { ErrorMessage, Loading } from "../components/UI";
import Share from "../components/Share";

export default function HostEditor() {
  const { partyId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [details, setDetails] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!isHost(partyId)) {
      setError("Use the browser where you created this invite to edit it.");
      return;
    }
    api
      .getParty(partyId)
      .then((p) => setDetails(detailsFromParty(p)))
      .catch((err) => setError(err.message));
  }, [partyId]);
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.updateParty(partyId, partyPayload(details));
      setStatus("saved");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }
  if (!details) return <Loading error={error} />;
  const dirty = status === "edited";
  return (
    <div className="split host">
      <form className="stack" onSubmit={save}>
        <h1>Edit invite</h1>
        <div className="actions">
          <Share
            path={`/p/${partyId}`}
            label="Share invite"
            disabled={dirty}
            initialOpen={!!location.state?.shareInvite}
            onClose={() => {
              if (location.state?.shareInvite) navigate(location.pathname, { replace: true });
            }}
          />
          <Link className="secondary" to={`/p/${partyId}/gallery`}>
            <Images /> Photo dump
          </Link>
        </div>
        <fieldset disabled={saving}>
          <Details
            details={details}
            setDetails={(d) => {
              setDetails(d);
              setStatus("edited");
            }}
          />
        </fieldset>
        <ErrorMessage>{error}</ErrorMessage>
        {dirty ? (
          <button className="primary" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        ) : (
          <Link className="primary" to={`/edit/${partyId}/studio`}>
            <Palette />
            Open design studio <ArrowUpRight />
          </Link>
        )}
        {status === "saved" && (
          <p className="meta">
            <Check />
            Changes saved
          </p>
        )}
      </form>
      <Preview details={details} />
    </div>
  );
}
