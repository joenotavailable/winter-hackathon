import { EventPicker } from "./EventPicker";
import { lazy, Suspense, useState, useLayoutEffect, useRef } from "react";
import { CalendarDays, MapPin, PartyPopper, Check, Expand, Eye } from "lucide-react";
import { Dialog, formatDate, formatTime } from "./UI";
import { eventInstant } from "../lib/calendar";
import { featuredThemes, themes, PosterArt, ThemeArt } from "./Artwork";

const SavedDesign = lazy(() => import("./Editor"));

export const defaultDetails = { title: "", date: "", time: "", location: "", theme: themes[0].id };

export function detailsFromParty(party) {
  const d = new Date(party.date);
  const local = party.date ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString() : "";
  return {
    ...party,
    date: local.slice(0, 10),
    time: local.slice(11, 16),
    theme: themes.some((t) => t.id === party.theme) ? party.theme : themes[0].id,
  };
}

export function partyPayload({ title, date, time, location, theme }) {
  return { title: title.trim(), date: eventInstant(date, time), location: location.trim(), theme };
}

function Field({ label, icon: Icon, ...props }) {
  return (
    <label>
      {label}
      <span className="input">
        <Icon />
        <input type="text" required aria-label={label} pattern={".*\\S.*"} {...props} />
      </span>
    </label>
  );
}

export function Details({ details, setDetails, hideTheme = !!details.canvasState }) {
  const [showThemes, setShowThemes] = useState(false);
  const chosen = themes.find((t) => t.id === details.theme);
  const visible =
    chosen && !featuredThemes.includes(chosen) ? [...featuredThemes.slice(0, 5), chosen] : featuredThemes;
  const field = (key) => ({
    value: details[key] ?? "",
    onChange: (e) => setDetails({ ...details, [key]: e.target.value }),
  });
  return (
    <div className="fields">
      <Field
        label="Party name"
        icon={PartyPopper}
        placeholder="Give your party a name"
        maxLength={70}
        {...field("title")}
      />
      <EventPicker details={details} setDetails={setDetails} />
      <Field
        label="Location"
        icon={MapPin}
        placeholder="Add a place or address"
        maxLength={120}
        {...field("location")}
      />
      {!hideTheme && (
        <fieldset>
          <legend className="theme-label">
            Invite theme
            <button type="button" onClick={() => setShowThemes(true)}>
              All themes <span>({themes.length})</span>
            </button>
          </legend>
          {showThemes && (
            <Dialog title="Invite themes" className="theme-dialog" close={() => setShowThemes(false)}>
              <h2>Invite themes</h2>
              <div className="theme-options">
                {themes.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    aria-pressed={t.id === details.theme}
                    onClick={() => {
                      setDetails({ ...details, theme: t.id });
                      setShowThemes(false);
                    }}
                  >
                    <span style={{ "--paper": t.paper }}>
                      <ThemeArt theme={t} />
                    </span>
                    {t.name}
                  </button>
                ))}
              </div>
            </Dialog>
          )}
          <div className="themes">
            {visible.map((theme) => (
              <label key={theme.id} style={{ "--paper": theme.paper }} title={theme.name}>
                <input
                  {...field("theme")}
                  type="radio"
                  name="theme"
                  value={theme.id}
                  checked={theme.id === details.theme}
                  aria-label={theme.name}
                />
                <ThemeArt theme={theme} />
                {theme.id === details.theme && (
                  <span>
                    <Check />
                  </span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}

function PosterTitle({ heading }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const element = ref.current;
    function fit() {
      // Use the printed area, including the actual font's character widths.
      if (!element.isConnected || !element.clientWidth) return;
      element.style.whiteSpace = "nowrap";
      element.style.fontSize = "12.5cqw";
      if (element.scrollWidth > element.clientWidth) {
        const size = (12.5 * element.clientWidth) / element.scrollWidth;
        if (size >= 8.5) element.style.fontSize = size + "cqw";
        else {
          element.style.whiteSpace = "normal";
          for (let n = 9.7; n >= 2.5; n -= 0.3) {
            element.style.fontSize = n + "cqw";
            if (element.scrollHeight <= element.clientHeight) break;
          }
        }
      }
    }
    fit();
    document.fonts.ready.then(fit);
    const observer = new ResizeObserver(fit);
    observer.observe(element.parentNode);
    return () => observer.disconnect();
  }, [heading]);
  return (
    <div className="poster-title" ref={ref}>
      {heading}
    </div>
  );
}

export function Poster({ details }) {
  const { title, date, time, location } = details;
  const theme = themes.find((t) => t.id === details.theme) || themes[0];
  if (details.canvasState)
    return (
      <div className="poster" style={{ aspectRatio: details.canvasState.design ? "600/786" : "600/650" }}>
        <Suspense fallback="Loading design…">
          <SavedDesign details={details} />
        </Suspense>
      </div>
    );
  const heading = title?.trim() || (theme.festival ? theme.name : "Party Time!");
  const place = location?.trim() || "Location";
  const dateLine = [date && formatDate(date + "T12:00"), time && formatTime("2000-01-01T" + time)]
    .filter(Boolean)
    .join("  ·  ");
  return (
    <div className="poster" style={{ "--paper": theme.paper, color: theme.ink, "--accent": theme.accent }}>
      <div className="print">
        <div className="invited">You’re invited</div>
        <PosterArt theme={theme} />
        <PosterTitle heading={heading} />
        <div className="poster-details">
          <div>
            <CalendarDays />
            {dateLine || "Date & time"}
          </div>
          <div>
            <MapPin />
            <span
              style={{ fontSize: place.length > 65 ? "3cqw" : place.length > 32 ? "3.65cqw" : undefined }}
            >
              {place}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Preview({ details, label = "Live preview" }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="preview">
      <div className="preview-tools">
        <span>
          <Eye />
          {label}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Expand invite"
          onClick={() => setOpen(true)}
        >
          <Expand />
        </button>
      </div>
      <div className="print-wrap">
        <Poster details={details} />
        <div className="tape" />
      </div>
      {open && (
        <Dialog className="expanded" title="Invite preview" close={() => setOpen(false)}>
          <Poster details={details} />
        </Dialog>
      )}
    </section>
  );
}
