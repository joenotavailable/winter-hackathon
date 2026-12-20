import { festivals } from "../templates/festivals";
import { FabricImage, IText } from "fabric";
import { formatDate, formatTime } from "../components/UI";

export const WIDTH = 600,
  HEIGHT = 786;
export const displayFont = "Dela Gothic One";
export const fonts = [displayFont, "DM Sans Variable", "Caveat", "Georgia", "Courier New"];
export const customKeys = ["slotId", "assetName", "drawingTool", "srcFromAttribute"];
export const palettes = ["#fff4df", "#ffda43", "#ffbcca", "#c3b2ff", "#b3ebc4", "#b3d8ff", "#fff", "#192b41"];
export const templates = [
  ...festivals,
  { name: "Disco night", color: palettes[1], hero: "Disco" },
  { name: "Happy hour", color: palettes[4], hero: "Cocktail" },
  { name: "After hours", color: palettes[3], hero: "Cosmic" },
  { name: "Birthday", color: palettes[2], hero: "Birthday" },
  { name: "Blank", color: "#ffffff" },
];

export async function loadFonts() {
  await Promise.all(fonts.slice(0, 3).map((font) => document.fonts.load('24px "' + font + '"')));
}

export function makeText(content, props) {
  return new IText(content, {
    originX: "center",
    originY: "center",
    left: 300,
    top: 400,
    fill: "#181714",
    fontSize: 42,
    fontFamily: displayFont,
    textAlign: "center",
    ...props,
  });
}

export async function makeImage(src, assetName, left = 300, top = 393, width = 144, angle = 0) {
  const image = await FabricImage.fromURL(src);
  image.set({ srcFromAttribute: true, assetName, originX: "center", originY: "center", left, top, angle });
  image.scaleToWidth(width);
  return image;
}

export function syncDetails(canvas, { title, location, date, time }) {
  const fields = {
    title,
    location,
    datetime: [date && formatDate(date + "T12:00"), time && formatTime("2000-01-01T" + time)]
      .filter(Boolean)
      .join("  •  "),
  };
  for (const o of canvas.getObjects()) {
    const value = fields[o.slotId];
    if (typeof value === "string" && value && o.text !== value) {
      o.set("text", value);
      if (o.getScaledWidth() > 550) o.scaleToWidth(550);
      o.setCoords();
    }
  }
  canvas.requestRenderAll();
}

export async function setTemplate(canvas, theme, assets, details) {
  const { hero, color, ink = "#171614", accent = ink } = theme;
  let images = [];
  if (hero) {
    const decor = theme.decor ?? [
      ["Sparkle", 92, 198, 80, -12],
      ["Sparkle", 507, 137, 64, 12],
      ["Sparkle", 482, 379, 86, 9],
      ["Sparkle", 132, 413, 46, -12],
      ["Sparkle", 170, 122, 31, -10],
      ["Sparkle", 527, 276, 34, 7],
    ];
    images = await Promise.all(
      [[hero, 300, 282, theme.festival ? 310 : 355, 0], ...decor].map(([name, ...args]) =>
        makeImage(assets[name], name, ...args),
      ),
    );
  }
  canvas.clear();
  canvas.backgroundColor = color;
  canvas.themeId =
    theme.id || { Disco: "disco", Cocktail: "cocktail", Cosmic: "cosmic", Birthday: "cake" }[hero] || "disco";
  if (hero) {
    const small = { fontFamily: "DM Sans Variable", fontWeight: 750, fontSize: 26, fill: ink };
    canvas.add(
      ...images,
      makeText("YOU’RE INVITED", { ...small, top: 56, charSpacing: 180, fontSize: 22 }),
      makeText(theme.name, {
        top: 532,
        angle: theme.festival ? 0 : -4,
        fontSize: theme.festival ? 64 : 52,
        fill: accent,
        slotId: "title",
        charSpacing: -40,
      }),
      makeText("Date & time", { ...small, top: 647, slotId: "datetime" }),
      makeText("Location", { ...small, top: 701, slotId: "location" }),
    );
    for (const o of canvas.getObjects()) if (o.width * o.scaleX > 550) o.scaleToWidth(550);
    syncDetails(canvas, details);
  }
  canvas.renderAll();
}

export function snapshot(canvas) {
  // Keep Fabric fractions intact through the API's DynamoDB JSON conversion.
  return JSON.stringify(canvas.toObject([...customKeys, "themeId"]));
}

export async function loadDesign(canvas, state, details) {
  await loadFonts();
  await canvas.loadFromJSON(state.design || state);
  if (state.design) syncDetails(canvas, details);
  canvas.renderAll();
}
