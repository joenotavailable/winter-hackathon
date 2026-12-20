import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Canvas } from "fabric";
import {
  ArrowLeft,
  ArrowRight,
  Undo2,
  Redo2,
  Type,
  Sticker,
  Pencil,
  PanelsTopLeft,
  Trash2,
  CopyPlus,
  BringToFront,
  SendToBack,
  FlipHorizontal2,
  Download,
  Eye,
  RotateCw,
  CalendarDays,
} from "lucide-react";
import { api } from "../api/client";
import { isHost, setHostSecret } from "../lib/identity";
import {
  WIDTH,
  HEIGHT,
  fonts,
  customKeys,
  palettes,
  templates,
  makeImage,
  makeText,
  setTemplate,
  loadDesign,
  loadFonts,
  snapshot,
  syncDetails,
} from "../lib/design";
import { quickThemes as themes, ThemeArt } from "../components/Artwork";
import { stickers, svgURI } from "../templates/stickers";
import { festivalAssets } from "../templates/festivalArt";
import { startingTemplate } from "../templates/sampleTemplates";
import { Details, defaultDetails, detailsFromParty, partyPayload } from "../components/Invite";
import { Dialog, ErrorMessage, Loading } from "../components/UI";
import { StickerLibrary, collectionURLs } from "../components/StickerLibrary";
import { DrawingTools, DrawPanel } from "../components/DrawPanel";
import { defaults, enableDrawing, isStroke, makeDrawing } from "../lib/drawing";
import "./studio.css";

function Tool({ name, icon: Icon, ...props }) {
  return (
    <button type="button" className="icon-button" title={name} aria-label={name} {...props}>
      <Icon />
    </button>
  );
}

function colorValue(color) {
  if (color?.length === 4) return "#" + [...color.slice(1)].map((c) => c + c).join("");
  return color;
}

export default function Studio({ onCreate }) {
  const { state } = useLocation();
  const { partyId } = useParams();
  const [details, setDetails] = useState(partyId ? null : state || defaultDetails);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!partyId) return;
    if (!isHost(partyId)) {
      setError("Open this studio in the browser where you created the party.");
      return;
    }
    api
      .getParty(partyId)
      .then((p) => setDetails(detailsFromParty(p)))
      .catch((err) => setError(err.message));
  }, [partyId]);
  return details ? (
    <Workspace onCreate={onCreate} initial={details} partyId={partyId} />
  ) : (
    <Loading error={error} />
  );
}

function Workspace({ initial, partyId, onCreate }) {
  const navigate = useNavigate();
  const mount = useRef(null);
  const artwork = useRef(null);
  const canvasRef = useRef(null);
  const history = useRef({ items: [], at: -1 });
  const [assets, setAssets] = useState(stickers);
  const [details, setDetails] = useState(initial);
  const [tool, setTool] = useState("Select");
  const [style, setStyle] = useState(defaults);
  const [filter, setFilter] = useState("");
  const [panel, setPanel] = useState("Elements");
  const [preview, setPreview] = useState("");
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [, redraw] = useState(0);
  const refresh = () => redraw((v) => v + 1);
  const canvas = canvasRef.current;
  const selected = canvas?.getActiveObject();
  const isText = selected?.text !== undefined;
  const { at, items } = history.current;
  const back = partyId ? `/edit/${partyId}` : "/";

  function remember() {
    const c = canvasRef.current;
    const h = history.current;
    const state = snapshot(c);
    if (h.items[h.at] !== state) {
      h.items = h.items.slice(0, h.at + 1);
      h.items.push(state);
      if (h.items.length > 35) h.items.shift();
      h.at = h.items.length - 1;
    }
    c.requestRenderAll();
    refresh();
  }

  useEffect(() => {
    const art = { ...stickers, ...festivalAssets };
    artwork.current.querySelectorAll("svg").forEach((svg, i) => {
      const theme = themes[i];
      art[theme.name] = svgURI(svg.innerHTML, theme.paper);
    });
    setAssets({ ...art, ...collectionURLs });
    const element = document.createElement("canvas");
    mount.current.replaceChildren(element);
    const c = new Canvas(element, {
      width: WIDTH,
      height: HEIGHT,
      selection: false,
      targetFindTolerance: 5,
      preserveObjectStacking: true,
    });
    canvasRef.current = c;
    let active = true;
    c.on("object:added", ({ target }) =>
      target.set({
        transparentCorners: false,
        cornerColor: "white",
        cornerStrokeColor: "#6543db",
        borderColor: "#6543db",
        cornerSize: 17,
        touchCornerSize: 34,
        cornerStyle: "circle",
        padding: 5,
        borderScaleFactor: 2,
      }),
    );
    for (const event of ["selection:created", "selection:updated", "selection:cleared"]) c.on(event, refresh);
    for (const event of ["selection:created", "selection:updated"]) {
      c.on(event, () => {
        if (c.getActiveObject()?.drawingTool) setPanel("Draw");
      });
    }
    c.on("object:modified", remember);
    // Once edited directly, a date caption is free-form artwork.
    c.on("text:changed", ({ target }) => {
      if (target.slotId === "datetime") target.slotId = undefined;
    });
    async function start() {
      await loadFonts();
      if (!active) return;
      if (initial.canvasState) await loadDesign(c, initial.canvasState, initial);
      else await setTemplate(c, startingTemplate(initial), art, initial);
      if (active) {
        remember();
        setBusy(false);
      }
    }
    start().catch(() => {
      if (active) setError("Couldn’t open the design. Reload this page to try again.");
    });
    return () => {
      active = false;
      c.dispose();
    };
  }, [initial]);

  function activate(name) {
    if (!canvas || busy) return;
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    if (name !== "Select") setPanel("Draw");
    if (isStroke(name) && !style.strokeWidth) setStyle({ ...style, strokeWidth: defaults.strokeWidth });
    setTool(name);
  }

  useLayoutEffect(() => {
    if (!canvas || tool === "Select") return;
    return enableDrawing(canvas, tool, style, () => {
      remember();
      if (tool !== "Pen" && tool !== "Eraser") setTool("Select");
    });
  }, [canvas, tool, style]);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function step(by) {
    const index = at + by;
    if (!items[index]) return;
    run(async () => {
      canvas.discardActiveObject();
      await canvas.loadFromJSON(items[index]);
      history.current.at = index;
      canvas.renderAll();
    });
  }
  function change(props) {
    selected.set(props);
    selected.setCoords();
    remember();
  }
  function add(object) {
    canvas.add(object);
    canvas.setActiveObject(object);
    remember();
  }
  function addAsset(name, x, y) {
    if (!Object.hasOwn(assets, name)) return;
    setTool("Select");
    run(async () => add(await makeImage(assets[name], name, x, y)));
  }
  function drop(event) {
    event.preventDefault();
    const bounds = mount.current.getBoundingClientRect();
    const point = {
      x: ((event.clientX - bounds.left) * WIDTH) / bounds.width,
      y: ((event.clientY - bounds.top) * HEIGHT) / bounds.height,
    };
    const shape = event.dataTransfer.getData("shape");
    if (shape) {
      const object = makeDrawing(shape, point, point, style);
      if (object) {
        setTool("Select");
        add(object);
      }
    } else addAsset(event.dataTransfer.getData("asset"), point.x, point.y);
  }
  function remove() {
    canvas.discardActiveObject();
    canvas.remove(selected);
    remember();
  }
  function duplicate() {
    run(async () => {
      const copy = await selected.clone(customKeys);
      copy.set({ left: selected.left + 25, top: selected.top + 25, slotId: undefined });
      add(copy);
    });
  }
  useEffect(() => {
    function key(e) {
      if (busy || editing || preview || selected?.isEditing || e.target.matches("input,select,textarea"))
        return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        step(e.shiftKey ? 1 : -1);
      }
      if (e.key === "Escape") activate("Select");
      if (!selected) return;
      if (["Backspace", "Delete"].includes(e.key)) {
        e.preventDefault();
        remove();
      }
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (move) {
        e.preventDefault();
        const speed = e.shiftKey ? 10 : 1;
        change({ left: selected.left + move[0] * speed, top: selected.top + move[1] * speed });
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  function eventDetails() {
    const title = canvas.getObjects().find((o) => o.slotId === "title")?.text;
    const location = canvas.getObjects().find((o) => o.slotId === "location")?.text;
    return {
      ...details,
      title: title || details.title,
      location: location && location !== "Location" ? location : details.location,
    };
  }
  function editDetails() {
    setError("");
    setEditing(eventDetails());
  }

  function applyDetails(e) {
    e.preventDefault();
    setDetails(editing);
    syncDetails(canvas, editing);
    remember();
    setEditing(null);
  }

  function save() {
    const current = eventDetails();
    if (
      !current.title?.trim() ||
      !current.location?.trim() ||
      !current.time ||
      !current.date ||
      current.title.length > 70 ||
      current.location.length > 120
    ) {
      editDetails();
      return;
    }
    run(async () => {
      canvas.discardActiveObject();
      syncDetails(canvas, current);
      const design = snapshot(canvas);
      if (new Blob([design]).size > 365000)
        throw new Error("This design is too large. Remove a few stickers before saving.");
      const payload = {
        ...partyPayload(current),
        theme: canvas.themeId || details.theme,
        canvasState: { design },
      };
      if (partyId) {
        await api.updateParty(partyId, payload);
        navigate(back, { replace: true, state: { shareInvite: true } });
      } else {
        const created = await api.createParty(payload);
        setHostSecret(created.partyId, created.hostSecret);
        onCreate?.();
        navigate(`/edit/${created.partyId}`, { replace: true, state: { shareInvite: true } });
      }
    });
  }
  const title = "Save and share invite";
  return (
    <div className="studio">
      <div hidden ref={artwork}>
        {themes.map((t) => (
          <ThemeArt key={t.id} theme={t} />
        ))}
      </div>
      <div className="studio-top">
        <Link to={back} aria-label="Back">
          <ArrowLeft />
        </Link>
        <h1>Invite editor</h1>
        <Tool name="Undo" icon={Undo2} disabled={busy || at <= 0} onClick={() => step(-1)} />
        <Tool name="Redo" icon={Redo2} disabled={busy || at >= items.length - 1} onClick={() => step(1)} />
        <Tool
          name="Preview invite"
          icon={Eye}
          disabled={busy}
          onClick={() => {
            canvas.discardActiveObject();
            setPreview(canvas.toDataURL({ multiplier: 2 }));
          }}
        />
        <button
          type="button"
          className="edit-details"
          disabled={busy}
          onClick={editDetails}
          aria-label="Edit event details"
        >
          <CalendarDays />
          <span>Details</span>
        </button>
        <button aria-label={title} className="button" disabled={busy} onClick={save}>
          Save &amp; share<span> invite</span>
          <ArrowRight />
        </button>
      </div>
      {!editing && <ErrorMessage>{error}</ErrorMessage>}
      <div className="studio-body">
        <aside>
          <div className="studio-tabs">
            {[
              ["Elements", Sticker],
              ["Draw", Pencil],
              ["Text", Type],
              ["Templates", PanelsTopLeft],
            ].map(([name, Icon]) => (
              <button
                key={name}
                aria-pressed={name === panel}
                onClick={() => {
                  setPanel(name);
                  if (name !== "Draw") setTool("Select");
                  else if (!selected?.drawingTool && tool === "Select") activate("Pen");
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
          </div>
          <div className="library" key={panel}>
            {panel === "Elements" && <StickerLibrary assets={assets} busy={busy} addAsset={addAsset} />}
            {panel === "Draw" && (
              <DrawPanel
                tool={tool}
                activate={activate}
                selected={selected}
                style={style}
                setStyle={setStyle}
                change={change}
                busy={busy}
              />
            )}
            {panel === "Templates" && (
              <>
                <h3>Templates</h3>
                <input
                  className="template-search"
                  type="search"
                  value={filter}
                  placeholder="Find a template"
                  aria-label="Find a template"
                  onChange={(e) => setFilter(e.target.value)}
                />
                {!templates.some((t) => t.name.toLowerCase().includes(filter.trim().toLowerCase())) && (
                  <small>No matching templates</small>
                )}
                <div className="templates">
                  {templates
                    .filter((t) => t.name.toLowerCase().includes(filter.trim().toLowerCase()))
                    .map((t) => (
                      <button
                        key={t.name}
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await setTemplate(
                              canvas,
                              t,
                              assets,
                              partyId || initial.title || details.title ? eventDetails() : initial,
                            );
                            remember();
                          })
                        }
                      >
                        <span style={{ background: t.color, color: t.accent || "#191816" }}>
                          {t.hero && (
                            <>
                              <i aria-hidden="true">YOU’RE INVITED</i>
                              <img src={assets[t.hero]} alt="" />
                              <b aria-hidden="true">{t.name}</b>
                            </>
                          )}
                        </span>
                        {t.name}
                      </button>
                    ))}
                </div>
              </>
            )}
            {panel === "Text" && (
              <>
                <h3>Add text</h3>
                <small>Double-click text on the invite to edit it.</small>
                <div className="add-type">
                  {fonts.map((family, i) => (
                    <button
                      key={family}
                      style={{ fontFamily: family }}
                      disabled={busy}
                      onClick={() => {
                        const text = makeText("Your text", { fontFamily: family });
                        add(text);
                        text.enterEditing();
                        text.selectAll();
                      }}
                    >
                      {["Heading", "Body text", "Handwriting", "Classic", "Typewriter"][i]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="paper-picker">
            <h3>Background</h3>
            <div>
              {palettes.map((color) => (
                <button
                  key={color}
                  style={{ background: color }}
                  aria-label={"Paper " + color}
                  aria-pressed={canvas?.backgroundColor === color}
                  disabled={busy}
                  onClick={() => {
                    canvas.backgroundColor = color;
                    remember();
                  }}
                />
              ))}
            </div>
          </div>
        </aside>
        <section className="workspace">
          <div className="tools">
            <DrawingTools tool={tool} activate={activate} disabled={busy} />
          </div>
          <div ref={mount} className="artboard" onDragOver={(e) => e.preventDefault()} onDrop={drop} />
          {selected ? (
            <div className="tools">
              {selected.drawingTool && (
                <Tool name="Drawing style" icon={Pencil} onClick={() => setPanel("Draw")} />
              )}
              {isText && (
                <>
                  <input
                    type="color"
                    value={colorValue(selected.fill)}
                    aria-label="Text color"
                    onChange={(e) => change({ fill: e.target.value })}
                  />
                  <select
                    aria-label="Font"
                    value={selected.fontFamily}
                    onChange={(e) => change({ fontFamily: e.target.value })}
                  >
                    {fonts.map((font) => (
                      <option key={font} value={font}>
                        {font.replace(" Variable", "")}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <Tool name="Duplicate" icon={CopyPlus} onClick={duplicate} />
              <Tool
                name="Bring to front"
                icon={BringToFront}
                onClick={() => {
                  canvas.bringObjectToFront(selected);
                  remember();
                }}
              />
              <Tool
                name="Send to back"
                icon={SendToBack}
                onClick={() => {
                  canvas.sendObjectToBack(selected);
                  remember();
                }}
              />
              <Tool
                name="Flip horizontally"
                icon={FlipHorizontal2}
                onClick={() => change({ flipX: !selected.flipX })}
              />
              <Tool
                name="Rotate 15 degrees"
                icon={RotateCw}
                onClick={() => {
                  selected.rotate(selected.angle + 15);
                  remember();
                }}
              />
              <Tool name="Remove" icon={Trash2} onClick={remove} />
            </div>
          ) : (
            <small>
              {tool === "Pen"
                ? "Draw freely. Choose Select or press Esc to finish."
                : tool === "Eraser"
                  ? "Tap or drag over a drawing to remove it. Stickers and text stay in place."
                  : tool !== "Select"
                    ? "Drag to draw or tap to place. Hold Shift to constrain."
                    : "Drag a sticker onto the invite or choose a drawing tool."}
            </small>
          )}
        </section>
      </div>
      {preview && (
        <Dialog title="Preview invite" className="expanded" close={() => setPreview("")}>
          <img src={preview} alt="Invitation preview" />
          <a className="button export" href={preview} download="invite.png">
            <Download />
            PNG
          </a>
        </Dialog>
      )}
      {editing && (
        <Dialog
          title="Event details"
          close={() => {
            if (!busy) setEditing(null);
          }}
        >
          <form className="stack" onSubmit={applyDetails}>
            <h2>Event details</h2>
            <Details details={editing} setDetails={setEditing} hideTheme />
            <ErrorMessage>{error}</ErrorMessage>
            <button className="primary" disabled={busy}>
              Apply details
            </button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
