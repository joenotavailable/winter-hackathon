import { stickers } from "../templates/stickers";
import { festivals } from "../templates/festivals";
import { festivalAssets } from "../templates/festivalArt";
// The same drawings are used at thumbnail and poster sizes.
function Spark({ x, y, size, tilt = 0, white = false }) {
  return (
    <path
      transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size / 20})`}
      d="M0-21Q2-2 16 0Q2 1 0 21Q-2 2-16 0Q-2-1 0-21Z"
      fill={white ? "#fffef2" : "currentColor"}
      stroke="currentColor"
      strokeWidth={white ? 2 : 1.5}
      strokeLinejoin="round"
    />
  );
}

// Project mirror tiles across the face of a tilted sphere.
function tilePoint(col, row) {
  const lat = (row / 14 - 0.5) * Math.PI;
  const lon = (col / 17 - 0.5) * Math.PI;
  const x = Math.sin(lon) * Math.cos(lat);
  const y = Math.sin(lat) * 0.958 + Math.cos(lon) * Math.cos(lat) * 0.286;
  return [x, y].map((n) => (n * 89).toFixed(1)).join(",");
}
const mirrors = [];
for (let r = 0; r < 13; r++) {
  for (let c = 0; c < 17; c++) {
    const shine = (Math.sin(24.67 * c + r * 44.31) * 43758.54) % 1;
    const dark = (r > 7 && c > 8) || (r < 5 && c < 6) || r > 9;
    if (shine < (dark ? 0.08 : -0.68)) continue;
    const path = [
      [c, r],
      [c + 1, r],
      [c + 1, r + 1],
      [c, r + 1],
    ]
      .map(([x, y]) => tilePoint(x, y))
      .join(" ");
    mirrors.push(
      <polygon
        key={r * 17 + c}
        points={path}
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinejoin="round"
        fill={shine > 0.44 || (r < 7 && c < 10 && shine > -0.05) ? "#fffdeb" : "var(--paper)"}
      />,
    );
  }
}
function Disco() {
  return (
    <>
      <g transform="translate(100 105) rotate(-19)">
        <circle cy="-95" r="7" fill="none" stroke="currentColor" strokeWidth="4" />
        <path d="M-14-87L-12-95H12L14-87Z" />
        <circle r="91.5" />
        {mirrors}
        <path
          d="M-78 -41Q-95 -3 -77 39M47 73Q69 60 78 40"
          fill="none"
          stroke="var(--paper)"
          strokeWidth="2.5"
        />
      </g>
      <Spark x={46} y={63} size={33} white tilt={-8} />
      <Spark x={161} y={133} size={27} white tilt={8} />
      <Spark x={124} y={41} size={14} white />
    </>
  );
}
function Cherries() {
  return (
    <g stroke="currentColor" strokeWidth="5" strokeLinejoin="round">
      <path d="M51 123Q55 69 124 22Q113 71 147 135" fill="none" strokeWidth="7" />
      <path d="M117 28Q78-6 24 41Q79 68 117 28ZM121 26Q169 12 183 70Q133 67 121 26Z" />
      {[
        [-3, 0],
        [84, 24],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M51 103C20 83-7 132 29 157C54 178 98 148 91 119Q84 94 51 103Z" />
          <path
            d="M25 129Q26 112 41 112"
            stroke="#fffef2"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      ))}
    </g>
  );
}
function Planet() {
  return (
    <g transform="rotate(-28 100 100)" stroke="currentColor" strokeWidth="5">
      <circle cx="100" cy="100" r="64" />
      <path
        d="M45 78Q94 109 153 76M61 60Q105 84 142 61M55 141Q108 160 145 140"
        stroke="var(--paper)"
        fill="none"
      />
      <path d="M37 85C-78 132 281 132 163 85L162 76C320 154-119 154 38 76Z" fill="#fffef2" />
      <path d="M33 98C42 114 151 118 166 97" stroke="#fffef2" fill="none" />
      <Spark x={147} y={69} size={27} white />
      <Spark x={32} y={42} size={14} />
    </g>
  );
}
function Martini() {
  return (
    <g
      transform="rotate(11 100 100)"
      stroke="currentColor"
      strokeWidth="6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M20 47H180L100 122Z" fill="#fffef2" />
      <path d="M100 122V178M59 181L100 174L139 181ZM44 70H154L100 120Z" />
      <path d="M150 12L94 89" fill="none" />
      <ellipse cx="113" cy="64" rx="13" ry="18" fill="var(--paper)" transform="rotate(42 113 64)" />
      <path d="M81 79L96 95" stroke="var(--paper)" strokeWidth="4" />
      <Spark x={46} y={123} size={20} />
      <Spark x={156} y={110} size={12} />
    </g>
  );
}
function Cake() {
  return (
    <g stroke="currentColor" strokeWidth="5" strokeLinejoin="round">
      <path d="M25 92Q100 58 175 92V160Q107 196 25 160Z" fill="#fffef2" />
      <path d="M26 121Q96 151 174 121V136Q97 164 26 136Z" />
      <path d="M25 98C27 133 50 100 64 118S93 102 112 119S147 95 159 109S183 90 164 87Q106 68 39 84Q25 87 25 98Z" />
      {[57, 100, 143].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i === 1 ? 3 : 14})`}>
          <path d="M-6 77V36H6V77Z" fill="#fffef2" />
          <path d="M-5 52L5 44M-5 68L5 60M0 25Q-15 21 3 1Q13 18 0 25Z" />
        </g>
      ))}
    </g>
  );
}
function Flower() {
  return (
    <g transform="rotate(-12 100 100)">
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse key={i} cx="100" cy="46" rx="28" ry="40" transform={`rotate(${45 * i} 100 100)`} />
      ))}
      <circle cx="100" cy="100" r="46" fill="var(--paper)" stroke="currentColor" strokeWidth="6" />
      <ellipse cx="87" cy="89" rx="4.8" ry="11" />
      <ellipse cx="113" cy="89" rx="4.8" ry="11" />
      <path
        d="M74 109C85 136 115 136 126 109"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </g>
  );
}

export const quickThemes = [
  { id: "disco", name: "Disco", paper: "#ffdb45", Art: Disco },
  { id: "cherry", name: "Cherry", paper: "#ffafcd", Art: Cherries },
  { id: "cosmic", name: "Cosmic", paper: "#bca4fa", Art: Planet },
  { id: "cocktail", name: "Cocktail", paper: "#a8dfbc", Art: Martini },
  { id: "cake", name: "Birthday", paper: "#ff9569", Art: Cake },
  { id: "bloom", name: "Bloom", paper: "#90c7fa", Art: Flower },
];

export const featuredThemes = [...festivals.slice(0, 5), quickThemes[0]];
export const themes = [...new Set([...featuredThemes, ...quickThemes, ...festivals])];

export function ThemeArt({ theme }) {
  if (theme.festival) return <img alt="" src={theme.artwork} />;

  return (
    <svg viewBox="0 0 200 200" fill="currentColor" aria-hidden="true">
      <theme.Art />
    </svg>
  );
}

export function PosterArt({ theme }) {
  if (theme.festival)
    return (
      <svg className="poster-art" viewBox="0 0 400 300" aria-hidden="true">
        <image href={theme.artwork} x="96" y="50" width="208" height="208" />
        {theme.decor.map(([name, x, y, size, angle = 0], i) => {
          const src =
            festivalAssets[name] ||
            stickers[name] ||
            "/stickers/" +
              { Star: "glowing-star", Heart: "heart-with-ribbon", Sparkle: "sparkles" }[name] +
              ".svg";
          return (
            <image
              key={i}
              href={src}
              x={(x - size / 2) / 1.5}
              y={(y - size / 2) / 1.5 - 33}
              width={size / 1.5}
              height={size / 1.5}
              transform={`rotate(${angle} ${x / 1.5} ${y / 1.5 - 33})`}
            />
          );
        })}
      </svg>
    );

  return (
    <svg className="poster-art" viewBox="0 0 400 300" aria-hidden="true" fill="currentColor">
      <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <path d="M-6 47C55 70 1 104 22 96S62 74 42 63S27 121 61 126" />
        <path d="M395 186C362 192 354 213 369 216C388 219 397 172 364 216Q350 236 367 259" />
        <path d="M59 239q-10-13 5-19t5-20t8-18" strokeWidth="5" />
        <path
          d="M305 63l6-10m2 18 15-11m-10 22 16-3M101 83 90 76m16-4-7-13M269 248l9 11m0-20 13 6"
          strokeWidth="3.6"
        />
        <path d="M355 22q-4 21 11 21t12 19" strokeWidth="5" />
      </g>
      <path d="m38 161 16-6 2 6-16 6zM69 49l6-4 9 14-6 4zM329 153l6-13 6 2-6 14zM88 255l5-11 6 2-5 12zM303 209l6-3 8 13-6 4zM377 109l10-6 3 5-10 7z" />
      <Spark x={62} y={18} size={19} tilt={-12} />
      <Spark x={89} y={135} size={23} tilt={12} />
      <Spark x={21} y={215} size={20} tilt={-7} />
      <Spark x={329} y={18} size={22} tilt={8} />
      <Spark x={352} y={109} size={29} tilt={14} />
      <Spark x={325} y={181} size={14} />
      <Spark x={122} y={238} size={13} />
      <Spark x={337} y={243} size={12} />
      <g transform="translate(94 43) scale(1.06)">
        <theme.Art />
      </g>
    </svg>
  );
}
