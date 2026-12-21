import { expiryText, useExpired } from "../lib/expiry";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowRight, Images, UserRound, CalendarDays, MapPin, Check, Minus, Plus } from "lucide-react";
import { isHost, rememberInvite } from "../lib/identity";
import { api } from "../api/client";
import { Preview, detailsFromParty } from "../components/Invite";
import { ErrorMessage, Loading, formatDate, formatTime } from "../components/UI";

export default function GuestInvite() {
  const { partyId } = useParams();
  if (isHost(partyId)) return <Navigate replace to={`/edit/${partyId}`} />;
  return <GuestPage partyId={partyId} />;
}

function GuestPage({ partyId }) {
  const [party, setParty] = useState(null);
  const [loadError, setLoadError] = useState("");
  const key = "rsvp_" + partyId;
  const [reply, setReply] = useState(
    () => JSON.parse(localStorage.getItem(key)) || { name: "", status: "yes", plusOnes: 0 },
  );
  const [submitted, setSubmitted] = useState(() => !!localStorage.getItem(key));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api
      .getParty(partyId)
      .then((party) => {
        rememberInvite(partyId);
        setParty(party);
      })
      .catch((err) => setLoadError(err.message));
  }, [partyId]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = {
        ...reply,
        name: reply.name.trim(),
        plusOnes: reply.status === "no" ? 0 : reply.plusOnes,
      };
      await api.rsvp(partyId, data);
      if (!localStorage.getItem(key)) setParty({ ...party, rsvpCount: Number(party.rsvpCount || 0) + 1 });
      localStorage.setItem(key, JSON.stringify(data));
      setSubmitted(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const details = useMemo(() => party && detailsFromParty(party), [party]);
  const expired = useExpired(party?.photoExpiresAt);
  if (!party) return <Loading error={loadError} />;
  return (
    <div className="split guest">
      <Preview details={details} label="Your invite" />
      <div className="stack">
        <div>
          <h1>{party.title}</h1>
          <p className="meta">
            <CalendarDays />
            {formatDate(party.date)} · {formatTime(party.date)}
          </p>
          <p className="meta">
            <MapPin />
            {party.location}
          </p>
        </div>
        <Link className="album-link" to={`/p/${partyId}/gallery`}>
          <Images />
          <span>
            Photo dump
            <small>
              {expired
                ? "This album has expired"
                : party.photoExpiresAt
                  ? "Available until " + expiryText(party.photoExpiresAt)
                  : "Add photos and download your favorites"}
            </small>
          </span>
          <ArrowRight />
        </Link>
        {submitted ? (
          <section className="stack">
            <h2>{{ yes: "You’re in!", maybe: "You’re a maybe", no: "We’ll miss you!" }[reply.status]}</h2>
            <button className="secondary" onClick={() => setSubmitted(false)}>
              Change RSVP
            </button>
          </section>
        ) : (
          <form className="stack" onSubmit={submit}>
            <div className="spread">
              <h3>Can you make it?</h3>
              <small>{party.rsvpCount || 0} RSVPs</small>
            </div>
            <div className="choices">
              {[
                ["yes", "Going"],
                ["maybe", "Maybe"],
                ["no", "Can’t go"],
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={reply.status === value}
                  onClick={() => setReply({ ...reply, status: value })}
                >
                  {value === reply.status && <Check />}
                  {label}
                </button>
              ))}
            </div>
            <label>
              Your name
              <span className="input">
                <UserRound />
                <input
                  required
                  pattern=".*\S.*"
                  placeholder="Enter your name"
                  value={reply.name}
                  onChange={(e) => setReply({ ...reply, name: e.target.value })}
                />
              </span>
            </label>
            {reply.status !== "no" && (
              <div className="spread">
                <strong>Additional guests</strong>
                <div className="actions">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Remove guest"
                    disabled={!reply.plusOnes}
                    onClick={() => setReply({ ...reply, plusOnes: reply.plusOnes - 1 })}
                  >
                    <Minus />
                  </button>
                  {reply.plusOnes}
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Add guest"
                    onClick={() => setReply({ ...reply, plusOnes: reply.plusOnes + 1 })}
                  >
                    <Plus />
                  </button>
                </div>
              </div>
            )}
            <ErrorMessage>{error}</ErrorMessage>
            <button className="primary" disabled={busy}>
              {busy ? "Sending…" : "Send RSVP"} <ArrowRight />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
