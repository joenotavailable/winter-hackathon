import { useEffect, useState } from "react";
import { Link, NavLink, useMatch, useLocation } from "react-router-dom";
import {
  Palette,
  Sun,
  Moon,
  CalendarDays,
  CircleHelp,
  ArrowUpRight,
  Plus,
  Mail,
  Images,
  Users,
  PencilLine,
} from "lucide-react";
import { isHost, hostedPartyIds } from "../lib/identity";
import { api } from "../api/client";
import { Dialog, formatDate } from "./UI";
import { themes, ThemeArt } from "./Artwork";

function Parties() {
  const [parties, setParties] = useState(null);
  useEffect(() => {
    Promise.all(
      hostedPartyIds().map((partyId) =>
        api.getParty(partyId).catch(() => ({ partyId, title: "Party unavailable" })),
      ),
    ).then(setParties);
  }, []);
  return (
    <>
      <h2>My parties</h2>
      <p>Parties you’ve created in this browser.</p>
      <div className="parties">
        {!parties ? (
          "Loading…"
        ) : !parties.length ? (
          <p>You haven’t created any parties yet.</p>
        ) : (
          parties.map((party) => {
            const theme = themes.find((t) => t.id === party.theme) || themes[0];
            return (
              <Link key={party.partyId} to={`/edit/${party.partyId}`}>
                <span className="mini" style={{ "--paper": theme.paper }}>
                  <ThemeArt theme={theme} />
                </span>
                <span>
                  {party.title}
                  <small>{formatDate(party.date)}</small>
                </span>
                <ArrowUpRight />
              </Link>
            );
          })
        )}
      </div>
      <Link className="button" to="/">
        <Plus /> Create a party
      </Link>
    </>
  );
}

function Guide() {
  return (
    <>
      <h2>How it works</h2>
      <div className="guide">
        <PencilLine />
        <div>
          <h3>Create your invite</h3>
          <p>Set a date and place, pick an illustration, then add text or stickers in Design studio.</p>
        </div>
        <Mail />
        <div>
          <h3>Share the link</h3>
          <p>Guests can RSVP without an account. Open My parties in this browser to check your guest list.</p>
        </div>
        <Images />
        <div>
          <h3>Collect the photos</h3>
          <p>
            Anyone with the link can upload photos and pick favorites. New albums close 10 days after the
            event.
          </p>
        </div>
      </div>
    </>
  );
}

function PartyNav({ partyId }) {
  const host = isHost(partyId);
  const invite = `/p/${partyId}`;
  return (
    <nav className="party-nav" aria-label="Party">
      {host && (
        <NavLink end to={`/edit/${partyId}`}>
          <PencilLine />
          Editor
        </NavLink>
      )}
      {host && (
        <NavLink to={`/edit/${partyId}/rsvp`}>
          <Users />
          Guests
        </NavLink>
      )}
      {!host && (
        <NavLink end to={invite}>
          <Mail />
          Invite
        </NavLink>
      )}
      <NavLink to={invite + "/gallery"}>
        <Images />
        Photo dump
      </NavLink>
    </nav>
  );
}

function ThemeSwitch() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("confetti:theme", next);
    setDark(!dark);
  }
  return (
    <button className="theme-switch" type="button" onClick={toggle} title={label} aria-label={label}>
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}

export default function Header({ draft }) {
  const [modal, setModal] = useState("");
  const match = useMatch("/:section/:partyId/*");
  const location = useLocation();
  useEffect(() => {
    setModal("");
    window.scrollTo(0, 0);
  }, [location]);
  return (
    <>
      <header>
        <div className="bar">
          <Link to="/" className="brand">
            <img src="/mark.svg" alt="" />
            Confetti
          </Link>
          <nav className="links">
            {!match && (
              <NavLink to="/photos" aria-label="Photo dump" className="demo-link" title="Your photo albums">
                <Images />
                <span>Photo dump</span>
              </NavLink>
            )}
            <Link
              className="studio-link"
              state={draft}
              to={match && isHost(match.params.partyId) ? `/edit/${match.params.partyId}/studio` : "/studio"}
              aria-label="Design studio"
            >
              <Palette />
              <span>Design studio</span>
            </Link>
            <button onClick={() => setModal("How it works")} aria-label="How it works">
              <CircleHelp />
              <span>How it works</span>
            </button>
            <ThemeSwitch />
            <button onClick={() => setModal("My parties")} aria-label="My parties" title="My parties">
              <CalendarDays />
              <span className="parties-label">My parties</span>
            </button>
          </nav>
        </div>
      </header>
      {match && !location.pathname.endsWith("/studio") && <PartyNav partyId={match.params.partyId} />}
      {modal && (
        <Dialog title={modal} close={() => setModal("")}>
          {modal === "My parties" ? <Parties /> : <Guide />}
        </Dialog>
      )}
    </>
  );
}
