import { festivalAssets } from "../templates/festivalArt";
import { festivals } from "../templates/festivals";
import { useState } from "react";
import { Search, ChevronDown } from "lucide-react";
import collection from "../templates/collection.json";

const names = {
  "christmas-tree": "Festive pine",
  headphone: "Headphones",
  "clinking-glasses": "Champagne toast",
  "hot-beverage": "Hot cocoa",
  "camera-with-flash": "Camera flash",
  "cloud-with-snow": "Snow cloud",
  "artist-palette": "Paint palette",
};
const entries = Object.entries(collection).flatMap(([category, ids]) =>
  ids.map((id) => ({
    category,
    id,
    name: names[id] || (id[0].toUpperCase() + id.slice(1)).replaceAll("-", " "),
  })),
);
const byName = new Map(entries.map((entry) => [entry.name, entry]));
export const collectionURLs = Object.fromEntries(
  entries.map(({ id, name }) => [name, "/stickers/" + id + ".svg"]),
);
const categories = ["All", "Festivals", ...Object.keys(collection)];
const originals = {
  Festivals: Object.keys(festivalAssets),
  Winter: ["Christmas tree", "Candy cane", "Gift", "Snowflake", "Ornament"],
  Party: ["Cocktail", "Birthday"],
  Music: ["Disco"],
  Nature: ["Bloom"],
  Food: ["Cherries"],
  Space: ["Cosmic", "Sparkle", "Star"],
  Love: ["Heart"],
};

export function StickerLibrary({ assets, addAsset, busy }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const query = search.trim().toLowerCase();
  const results = Object.keys(assets).filter((name) => {
    const item = byName.get(name);
    const group = item?.category || Object.keys(originals).find((group) => originals[group].includes(name));
    const terms = [
      name,
      item?.id?.replaceAll("-", " "),
      festivals.find((t) => t.hero === name)?.name,
      group,
      group === "Winter" && "christmas holiday",
      group === "Party" && "birthday",
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return (category === "All" || category === group) && terms.includes(query);
  });
  return (
    <>
      <div className="sticker-search">
        <label>
          <Search />
          <input
            type="search"
            placeholder="Search stickers"
            aria-label="Search stickers"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="filter-row">
          <label>
            {category === "All" ? "All stickers" : category}
            <ChevronDown />
            <select
              aria-label="Sticker category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((group) => (
                <option key={group} value={group}>
                  {group === "All" ? "All stickers" : group}
                </option>
              ))}
            </select>
          </label>
          <span aria-live="polite">
            {results.length} {results.length === 1 ? "sticker" : "stickers"}
          </span>
        </div>
      </div>
      {results.length ? (
        <div className="stickers">
          {results.map((name) => (
            <button key={name} title={name} disabled={busy} aria-label={name} onClick={() => addAsset(name)}>
              <img
                alt={name}
                loading="lazy"
                draggable
                src={assets[name]}
                onDragStart={(e) => e.dataTransfer.setData("asset", name)}
              />
            </button>
          ))}
        </div>
      ) : (
        <div className="no-stickers">
          No matches.{" "}
          <button
            onClick={() => {
              setCategory("All");
              setSearch("");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </>
  );
}
