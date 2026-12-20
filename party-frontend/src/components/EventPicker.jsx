import { useState } from "react";
import { CalendarDays, Clock3, ChevronLeft, ChevronRight, ChevronDown, Check } from "lucide-react";
import { Dialog, formatDate, formatTime } from "./UI";
import { calendarDays, dayKey, nextDay } from "../lib/calendar";
import "./eventPicker.css";

const pad = (n) => String(n).padStart(2, "0");
const hours = Array.from({ length: 12 }, (_, i) => i + 1);
const minutes = Array.from({ length: 60 }, (_, i) => pad(i));
const timeText = (time) => formatTime("2000-01-01T" + time);

function Calendar({ value, pick }) {
  const today = new Date();
  const [month, setMonth] = useState(() => (value ? new Date(value + "T12:00") : today));
  const first = month.getMonth();
  function shift(delta) {
    setMonth(new Date(month.getFullYear(), first + delta, 1, 12));
  }
  return (
    <>
      <div className="spread month-nav">
        <button type="button" aria-label="Previous month" className="icon-button" onClick={() => shift(-1)}>
          <ChevronLeft />
        </button>
        <h3 aria-live="polite">{formatDate(month, { month: "long", year: "numeric" })}</h3>
        <button type="button" aria-label="Next month" className="icon-button" onClick={() => shift(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="calendar-days">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
          <small key={day}>{day}</small>
        ))}
        {calendarDays(month).map((day) => {
          const key = dayKey(day);
          return (
            <button
              type="button"
              key={key}
              className={day.getMonth() !== first ? "outside" : ""}
              aria-pressed={key === value}
              aria-current={key === dayKey(today) ? "date" : undefined}
              aria-label={formatDate(day, { dateStyle: "full" })}
              onClick={() => pick(key)}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>
      <div className="date-shortcuts">
        {[
          ["Today", 0],
          ["Tomorrow", 1],
          ["Saturday", 6 - today.getDay()],
        ].map(([name, delta]) => (
          <button type="button" key={name} onClick={() => pick(dayKey(nextDay(today, delta)))}>
            {name}
          </button>
        ))}
      </div>
    </>
  );
}

function TimeChoice({ value, pick }) {
  const [time, setTime] = useState(value || "19:00");
  const hour = Number(time.slice(0, 2)),
    minute = time.slice(3);
  const pm = hour >= 12;
  const update = (h, m = minute) => setTime(pad(h) + ":" + m);
  return (
    <>
      <div className="clock-input">
        <select
          aria-label="Hour"
          value={hour % 12 || 12}
          onChange={(e) => update((Number(e.target.value) % 12) + (pm ? 12 : 0))}
        >
          {hours.map((h) => (
            <option key={h} value={h}>
              {pad(h)}
            </option>
          ))}
        </select>
        <strong>:</strong>
        <select aria-label="Minute" value={minute} onChange={(e) => update(hour, e.target.value)}>
          {minutes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <div>
          {["AM", "PM"].map((period, i) => (
            <button
              key={period}
              type="button"
              aria-pressed={Boolean(i) === pm}
              onClick={() => update((hour % 12) + 12 * i)}
            >
              {period}
            </button>
          ))}
        </div>
      </div>
      <div className="date-shortcuts">
        {["12:00", "17:00", "19:00", "20:30"].map((t) => (
          <button type="button" key={t} aria-pressed={t === time} onClick={() => setTime(t)}>
            {timeText(t)}
          </button>
        ))}
      </div>
      <button className="primary" type="button" onClick={() => pick(time)}>
        <Check />
        Set {timeText(time)}
      </button>
    </>
  );
}

export function EventPicker({ details, setDetails }) {
  const [panel, setPanel] = useState(null);
  const [required, setRequired] = useState(false);
  function pick(value) {
    setDetails({ ...details, [panel]: value });
    setPanel(panel === "date" && !details.time ? "time" : null);
  }
  return (
    <div className="when">
      {["date", "time"].map((type) => {
        const date = type === "date",
          label = date ? "Date" : "Time",
          Icon = date ? CalendarDays : Clock3;
        const value = details[type];
        return (
          <div key={type} className="date-field">
            <span className="label">{label}</span>
            <button
              className="input picker"
              type="button"
              aria-label={label}
              aria-haspopup="dialog"
              aria-invalid={required && !value}
              onClick={() => setPanel(type)}
            >
              <Icon />
              <span className={value ? "" : "placeholder"}>
                {!value
                  ? "Select " + type
                  : date
                    ? formatDate(value + "T12:00", { day: "numeric", month: "short", year: "numeric" })
                    : timeText(value)}
              </span>
              <ChevronDown />
            </button>
            <input
              className="date-validation"
              tabIndex="-1"
              aria-hidden="true"
              required
              value={value || ""}
              onChange={() => {}}
              onInvalid={(e) => {
                e.preventDefault();
                setRequired(true);
                setPanel(details.date ? "time" : "date");
              }}
            />
          </div>
        );
      })}
      {panel && (
        <Dialog className="event-picker" title={"Choose " + panel} close={() => setPanel(null)}>
          <h2>{panel === "date" ? "Choose a date" : "Choose a time"}</h2>
          {panel === "date" ? (
            <Calendar value={details.date} pick={pick} />
          ) : (
            <TimeChoice value={details.time} pick={pick} />
          )}
        </Dialog>
      )}
    </div>
  );
}
