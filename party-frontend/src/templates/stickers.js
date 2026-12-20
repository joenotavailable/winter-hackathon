// Drawings are embedded in the saved document, so links never expire.
const tree = `
<path fill="#855131" d="M87 141h26v51H87z"/>
<path fill="#115c47" d="M100 14L37 90H61L24 133H53L12 178Q100 196 188 178L147 133H176L139 90H163Z"/>
<path d="M59 81Q108 91 136 70M50 118Q109 134 150 105M41 160Q121 170 159 146" fill="none" stroke="#ffde78" stroke-width="5"/>
<path fill="#ffb62e" d="M100 0L109 17L129 21L114 35L117 54L100 45L82 54L85 35L71 21L91 17Z"/>
<g fill="#ff5346"><circle cx="92" cy="86" r="10"/><circle cx="121" cy="117" r="10"/><circle cx="71" cy="153" r="11"/><circle cx="142" cy="161" r="8"/></g>
<g fill="#fff9e6"><circle cx="110" cy="64" r="6"/><circle cx="70" cy="112" r="6"/><circle cx="98" cy="141" r="7"/><circle cx="124" cy="173" r="6"/></g>`;
const cane = `<g transform="rotate(26 100 100)" stroke-linecap="round" fill="none">
<path d="M75 184V54C75 2 152 2 152 54V63" stroke="#ae2231" stroke-width="33"/>
<path d="M75 184V54C75 2 152 2 152 54V63" stroke="#fff9df" stroke-width="29"/>
<path d="M61 178L89 165M61 142L89 129M61 106L89 93M61 70L89 57M69 27L95 40M105 4L113 33M150 15L130 39M166 51L138 59" stroke="#e3333b" stroke-width="13" stroke-linecap="butt"/></g>`;
const present = `<path d="M100 78C-18 57 36-40 100 78C146-36 215 51 100 78Z" stroke="#e3303b" stroke-width="17" fill="none"/>
<path d="M23 91H177V188H23Z" fill="#f04d45"/><path d="M12 65H188V99H12Z" fill="#cb2732"/>
<path fill="#ffc43d" d="M84 65H116V188H84Z"/><path d="M26 125H174" stroke="#ffc43d" stroke-width="17"/>`;
const snow = Array.from(
  { length: 6 },
  (_, i) =>
    `<path d="M100 100V12M69 30L100 59L131 30" stroke="#65a6dc" fill="none" stroke-width="11" stroke-linecap="round" transform="rotate(${i * 60} 100 100)"/>`,
).join("");
const star = `<path fill="#ffb421" d="M99 3L124 68L195 72L140 117L158 190L100 149L40 190L59 117L4 72L76 68Z"/>`;
const heart = `<path fill="#eb3847" d="M100 184C-87 80 56-38 100 52C148-38 281 80 100 184Z"/>`;
const spark = `<path fill="#18171b" d="M98 0Q108 88 179 101Q113 111 98 200Q86 112 17 101Q86 87 98 0"/>`;
const bauble = `<path fill="none" stroke="#995920" stroke-width="6" d="M100 29C58-5 142-5 100 29"/><path fill="#d69335" d="M79 25H121V63H79Z"/><circle fill="#eb423c" cx="100" cy="117" r="75"/><path fill="none" stroke="#ffecb2" stroke-width="12" d="M28 115L53 139L77 111L100 141L123 111L147 139L172 115M56 85Q69 63 93 63"/>`;
const art = {
  "Christmas tree": tree,
  "Candy cane": cane,
  Gift: present,
  Snowflake: snow,
  Ornament: bauble,
  Star: star,
  Heart: heart,
  Sparkle: spark,
};
export const stickers = Object.fromEntries(Object.entries(art).map(([name, body]) => [name, svgURI(body)]));

export function svgURI(body, paper = "#ffd841") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="640" height="640" fill="#171614">${body}</svg>`;
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(svg.replaceAll("var(--paper)", paper).replaceAll("currentColor", "#171614"))
  );
}
