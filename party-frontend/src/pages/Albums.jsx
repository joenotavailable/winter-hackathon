import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, Images, MailOpen, Plus } from "lucide-react";
import { hostedPartyIds, receivedPartyIds } from "../lib/identity";
import { api } from "../api/client";
import { formatDate, formatTime, Loading } from "../components/UI";
import { ThemeArt, themes } from "../components/Artwork";
import { expiryText, useExpired } from "../lib/expiry";
import "./albums.css";

function Album({ party }) {
  const expired = useExpired(party.photoExpiresAt);
  const theme = themes.find((t) => t.id === party.theme) || themes[0];
  return (
    <Link className="album-row" to={`/p/${party.partyId}/gallery`}>
      <span className="mini" style={{ "--paper": theme.paper }}>
        <ThemeArt theme={theme} />
      </span>
      <div>
        <h3>{party.title}</h3>
        {party.date && (
          <p>
            <CalendarDays />
            {formatDate(party.date, { month: "short", day: "numeric", year: "numeric" })} ·{" "}
            {formatTime(party.date)}
          </p>
        )}
        {party.photoExpiresAt && (
          <small>{expired ? "Album expired" : "Available until " + expiryText(party.photoExpiresAt)}</small>
        )}
      </div>
      <ArrowUpRight />
    </Link>
  );
}

export default function Albums() {
  const [events, setEvents] = useState(null);
  useEffect(() => {
    const invited = receivedPartyIds();
    const hosts = hostedPartyIds();
    Promise.all(
      [...invited, ...hosts].map(async (id) => {
        const party = await api.getParty(id).catch(() => ({ partyId: id, title: "Event unavailable" }));
        return { ...party, host: hosts.includes(id) };
      }),
    ).then((items) => setEvents(items.sort((a, b) => String(b.date || "").localeCompare(a.date || ""))));
  }, []);
  const guests = events?.filter((e) => !e.host);
  const hosting = events?.filter((e) => e.host);
  return (
    <div className="page albums">
      <div className="page-head">
        <h1>Photo dump</h1>
        <Link className="button" to="/">
          <Plus />
          Create a party
        </Link>
      </div>
      <p>Pick an event to open its shared album.</p>
      {!events ? (
        <Loading />
      ) : (
        <>
          <section>
            <h2>
              <MailOpen />
              Invites received
            </h2>
            {guests.length ? (
              guests.map((item) => <Album key={item.partyId} party={item} />)
            ) : (
              <div className="no-albums">
                <span className="album-print">
                  <Images />
                </span>
                <h3>No invites yet</h3>
                <p>Open an invite link in this browser to find its photos here.</p>
              </div>
            )}
          </section>
          {!!hosting.length && (
            <section>
              <h2>
                <CalendarDays />
                You’re hosting
              </h2>
              {hosting.map((item) => (
                <Album key={item.partyId} party={item} />
              ))}
            </section>
          )}
          {guests.length > 0 && <small>Invites are remembered in this browser.</small>}
        </>
      )}
    </div>
  );
}
