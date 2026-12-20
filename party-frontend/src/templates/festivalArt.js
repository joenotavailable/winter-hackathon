import { svgURI } from "./stickers.js";

// Every motif uses the same square coordinate system as the studio stickers.
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const group = (transform, body) => `<g transform="${transform}">${body}</g>`;
const at = (x, y, scale, body, angle = 0) =>
  group(`translate(${x} ${y}) rotate(${angle}) scale(${scale}) translate(-100 -100)`, body);
const circle = (r, fill, x = 100, y = 100) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const ring = (r, stroke, width) =>
  `<circle cx="100" cy="100" r="${r}" stroke="${stroke}" stroke-width="${width}" fill="none"/>`;
const radial = (n, body, offset = 0) =>
  repeat(n, (i) => group(`rotate(${(i * 360) / n + offset} 100 100)`, body));
const gold = "#ffc33c",
  sun = "#ffe883",
  red = "#e53c33",
  pink = "#ff5984",
  leaf = "#07835b",
  ivory = "#fff8d9",
  navy = "#17285c";
const petals = (n, r, w, fill, offset = 0) =>
  radial(n, `<ellipse cx="100" cy="${100 - r / 2}" rx="${w}" ry="${r / 2}" fill="${fill}"/>`, offset);
const flower =
  petals(14, 98, 20, "#eb6323") +
  petals(14, 83, 17, gold, 13) +
  petals(10, 55, 16, "#ff8a12") +
  circle(25, "#a52a38") +
  circle(15, sun);
const daisy = petals(10, 98, 20, ivory) + circle(32, gold) + circle(18, "#ff8b28");
const diamond = '<path d="M100 0Q112 86 182 100Q112 114 100 200Q88 114 18 100Q88 86 100 0" fill="#ffcb45"/>';
const flame =
  '<path d="M99 4C100 64 43 87 44 139A56 56 0 0 0 156 139C156 90 118 66 99 4" fill="#ff931b"/><path d="M100 72Q48 158 100 190Q149 170 100 72" fill="#ffed77"/><path d="M100 126Q70 167 100 186Q128 169 100 126" fill="#fffbe6"/>';
const diya =
  radial(18, '<path d="M100 10V22" stroke="#ffc54c" stroke-width="3" stroke-linecap="round"/>') +
  '<path d="M66 181L79 154H121L134 181Z" fill="#ffb328"/><path d="M6 114Q100 94 194 114Q179 177 100 173Q22 177 6 114" fill="#d83846"/><ellipse cx="100" cy="114" rx="94" ry="13" fill="#ffe58d"/><ellipse cx="100" cy="114" rx="83" ry="8" fill="#9b2833"/><path d="M22 136Q103 173 178 136" fill="none" stroke="#ff981b" stroke-width="6"/>' +
  repeat(9, (i) => circle(3, ivory, 36 + i * 16, 134 + 9 * Math.sin((i * Math.PI) / 8))) +
  at(100, 62, 0.54, flame);
const pookalam =
  circle(97, "#217749") +
  petals(24, 98, 11, "#9cc43c") +
  circle(84, red) +
  petals(16, 83, 15, gold) +
  petals(16, 73, 11, ivory, 11.25) +
  circle(53, "#aa1c51") +
  petals(8, 52, 14, "#ff7437") +
  petals(8, 41, 12, "#fddb42", 22.5) +
  circle(23, leaf) +
  at(100, 100, 0.2, flower);
const bow =
  '<path d="M35 28L60 140L171 165" stroke="#ffe6a2" fill="none" stroke-width="3"/><path d="M35 28C20 95 92 119 60 140C82 110 101 178 171 165" stroke="#e44726" fill="none" stroke-width="15" stroke-linecap="round"/><path d="M35 28C20 95 92 119 60 140C82 110 101 178 171 165" stroke="#ffc024" fill="none" stroke-width="7"/><path stroke="#691731" stroke-width="7" d="M23 177L163 37"/><path d="M179 21L131 37L155 45L163 69Z" fill="#ed3d29"/><path d="M20 185L22 153L49 126L49 151L75 151L48 178Z" fill="#08776b"/>' +
  circle(10, "#ffad14", 60, 140);
function egg(a, b, c) {
  return (
    `<path fill="${a}" d="M100 4C55 4 24 85 24 126C24 216 176 216 176 126C176 85 145 4 100 4"/><path d="M39 75Q104 95 161 75M33 143Q100 162 167 143" stroke="${b}" stroke-width="15" fill="none"/><path d="M27 114L49 100L73 126L100 102L126 126L151 100L173 114" stroke="${c}" stroke-width="9" fill="none"/>` +
    repeat(3, (i) => circle(6, c, 74 + 26 * i, 54))
  );
}
const eggs =
  at(64, 100, 0.68, egg("#f884a8", gold, ivory), -24) +
  at(139, 107, 0.63, egg("#59bd9f", "#d5f59e", ivory), 21) +
  at(93, 131, 0.64, egg("#8a68d4", "#ffb6db", sun), 5) +
  at(155, 162, 0.22, daisy) +
  at(50, 55, 0.16, daisy);
const powder = (fill) =>
  `<path d="M8 114Q36 100 100 38Q152 95 192 114" fill="${fill}"/><path d="M6 112H194Q180 175 100 168Q21 175 6 112" fill="#993964"/><path d="M14 123H186M33 146H167" stroke="#ffcb52" stroke-width="8"/>`;
const holi =
  petals(11, 97, 17, "#ff5984") +
  petals(7, 89, 17, "#ff8f1e", 21) +
  at(54, 102, 0.53, powder("#0eb0b8"), -14) +
  at(145, 104, 0.53, powder("#8f46d3"), 14) +
  at(98, 144, 0.63, powder("#ff226b")) +
  circle(6, "#7542d7", 34, 35) +
  circle(9, leaf, 154, 24);
const dandiya =
  repeat(2, (i) =>
    group(
      `rotate(${i ? 40 : -40} 100 100)`,
      `<rect x="90" y="3" width="20" height="194" rx="8" fill="${i ? pink : leaf}"/>` +
        repeat(
          9,
          (k) => `<path d="M90 ${17 + 20 * k}h20" stroke="${k % 2 ? ivory : gold}" stroke-width="8"/>`,
        ) +
        circle(13, gold, 100, 15),
    ),
  ) + at(100, 99, 0.34, flower);
const lantern =
  '<path d="M100 0V40" stroke="#ffbc39" stroke-width="5"/><path d="M40 65L100 23L160 65L143 153L100 195L57 153Z" fill="#e88c24"/><path d="M42 66H158L143 153H57Z" fill="#ffec82"/><path d="M72 65L79 152M128 65L121 152M46 74H154M57 146H143" stroke="#ef7330" stroke-width="6"/>' +
  at(100, 107, 0.22, diamond);
const crescent =
  '<path d="M138 13A94 94 0 1 0 191 142A82 82 0 0 1 138 13Z" fill="#ffca52"/>' +
  at(131, 80, 0.51, lantern) +
  at(173, 44, 0.16, diamond) +
  at(91, 51, 0.15, diamond);
const pot =
  '<path d="M95 121Q28 100 32 10Q80 48 95 121M110 117Q145 22 190 8Q184 76 110 117Z" fill="#188357"/><path d="M35 82H165C142 94 194 132 151 180Q100 200 49 180C6 132 58 94 35 82" fill="#d65028"/><path d="M33 128H167M34 154H166M35 86H165" stroke="#ffcc45" stroke-width="10"/><path d="M46 137L61 148L83 137L100 148L119 137L139 148L154 137" stroke="#fff6b0" stroke-width="5" fill="none"/><path d="M45 79C31 48 68 54 73 59C75 17 119 20 118 53Q156 27 155 78Q153 111 133 103Q118 67 108 89C108 132 86 125 85 94Q84 67 45 79" fill="#fffef3"/>';
const kite =
  '<path d="M100 142Q155 183 89 186T42 161" stroke="#323673" stroke-width="3" fill="none"/><path d="M24 72L100 6L176 72L100 154Z" fill="#ee3359"/><path d="M24 72L100 6V72H176L100 154V72Z" fill="#ffc433"/><path d="M100 6V154M24 72Q102 12 176 72" stroke="#582859" fill="none" stroke-width="3"/><path d="M72 137L129 169H72L129 137Z" fill="#12a57f"/>';
const rakhi =
  '<path d="M0 100H200" stroke="#b9172d" stroke-width="13"/><path d="M0 100H200" stroke="#ff9d10" stroke-width="4"/>' +
  repeat(2, (i) => circle(9, gold, 16 + 168 * i, 100)) +
  at(100, 100, 0.73, pookalam) +
  circle(21, "#ae1234") +
  circle(14, gold) +
  circle(7, "#de1546");
const durga =
  repeat(2, (i) =>
    group(
      i ? "translate(200 0) scale(-1 1)" : "",
      '<path d="M7 62Q48 53 92 101Q51 71 7 62M5 81Q60 82 91 126Q39 139 5 81" fill="#411021"/><path d="M21 92Q57 96 81 121Q47 124 21 92" fill="#fff4bd"/>' +
        circle(11, "#411021", 51, 108) +
        circle(3, "white", 53, 105),
    ),
  ) +
  circle(13, "#ea3739", 100, 66) +
  '<path d="M100 7Q124 32 100 49Q76 32 100 7M78 158Q95 151 100 156Q106 151 122 158Q99 181 78 158" fill="#c01732"/><circle cx="121" cy="143" r="16" stroke="#d19826" stroke-width="4" fill="none"/>';
const ganesha =
  '<g fill="#fd9863"><path d="M82 65Q-26 2 23 111Q37 149 83 112M118 65Q226 2 177 111Q163 149 117 112"/><path d="M63 113Q14 41 100 39Q179 45 137 110Q108 122 118 156Q142 184 160 136Q174 198 122 194Q78 192 82 132Z"/></g><path d="M42 57L62 19L80 38L100 0L120 38L138 19L158 57Z" fill="#ffcc28"/><path d="M78 126L50 143L65 110M134 116L151 141L125 127" fill="#fff8dd"/><path d="M65 93L84 99M135 93L116 99" stroke="#591f36" stroke-width="5" stroke-linecap="round"/>' +
  circle(7, "#d12b39", 100, 76);
const feather =
  '<path d="M73 147C10 111 52 30 134 2Q175 101 73 147" fill="#26a077"/><path d="M70 145L120 27M79 117L62 79M84 98L119 80" stroke="#a1da36" stroke-width="5"/>' +
  circle(29, gold, 102, 65) +
  circle(22, "#0fabb1", 102, 65) +
  circle(14, navy, 102, 65) +
  group(
    "rotate(-24 100 130)",
    '<rect x="1" y="118" width="198" height="24" fill="#ffaf2e" rx="8"/>' +
      repeat(6, (i) => circle(4, "#753e18", 68 + i * 17, 130)) +
      '<path d="M14 118V142M23 118V142M173 118V142M182 118V142" stroke="#ed4744" stroke-width="6"/>',
  );
const dhol = group(
  "rotate(-18 100 100)",
  '<rect x="30" y="43" width="140" height="114" fill="#ba2346"/><ellipse fill="#ffe193" cx="31" cy="100" rx="25" ry="56"/><ellipse fill="#fff4c7" stroke="#c26320" stroke-width="6" cx="167" cy="100" rx="26" ry="57"/><path d="M36 45L151 74L55 102L151 126L39 154M154 46L54 74L144 102L50 126L161 154" fill="none" stroke="#ffca4c" stroke-width="5"/>',
);
const fire =
  at(100, 82, 0.77, flame) +
  at(62, 102, 0.55, flame, -22) +
  at(140, 99, 0.55, flame, 23) +
  '<path d="M36 145L164 183M36 183L164 145" stroke="#a04823" stroke-width="22" stroke-linecap="round"/>';
const chakra =
  ring(89, "#133686", 7) +
  radial(24, '<path d="M100 11L104 73L100 100L96 73Z" fill="#133686"/>') +
  circle(13, "#133686");
const flag =
  '<path fill="#f58a1f" d="M5 40H195V80H5Z"/><path fill="white" d="M5 80H195V120H5Z"/><path fill="#16824e" d="M5 120H195V160H5Z"/>' +
  at(100, 100, 0.21, chakra);
const temple =
  repeat(3, (i) =>
    at(
      44 + 56 * i,
      89,
      i === 1 ? 0.51 : 0.4,
      '<path fill="#ffb435" d="M25 102C-12 49 91 42 100 4C109 42 212 49 175 102Z"/><path fill="#ffde78" d="M25 102H175V186H25Z"/>',
    ),
  ) +
  '<path d="M16 124H184V180H16Z" fill="#e8921e"/><path d="M10 124H190M19 177H181" stroke="#fff1ab" stroke-width="7"/>' +
  repeat(5, (i) => `<path d="M${30 + i * 30} 170v-22q10-20 20 0v22Z" fill="#703e34"/>`);
const emblem = circle(95, ivory) + chakra;

const flute = `<path d="M65 111V171M37 174H93" stroke="#ffe6b3" stroke-width="7" stroke-linecap="round"/>
<path d="M37 32H93L88 96C84 128 45 128 42 96Z" fill="#fff8d2" stroke="#ffdf98" stroke-width="4"/>
<path d="M43 56Q62 64 87 53L83 95C81 121 50 121 47 95Z" fill="#f39729"/>
<path d="M52 41L56 95" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>${circle(4, ivory, 71, 70)}${circle(3, sun, 66, 91)}${circle(5, sun, 61, 50)}`;
const cheers =
  group("rotate(22 65 109)", flute) +
  group("translate(200 0) scale(-1 1) rotate(22 65 109)", flute) +
  at(100, 16, 0.12, diamond) +
  at(33, 31, 0.14, diamond) +
  at(172, 62, 0.12, diamond);
const casserole = `
 <path d="M66 50Q47 38 65 22M102 46Q84 28 103 12M138 50Q119 38 137 22" fill="none" stroke="#fff4d7" stroke-width="6" stroke-linecap="round"/>
 <path d="M32 102H14q-18-1-8-15h36M165 102h21q18-1 8-15h-36" fill="#923539"/>
 <path d="M21 91H179L167 152Q163 177 137 177H63Q37 177 33 152Z" fill="#db4537"/>
 <path d="M44 122h112M49 151h102" stroke="#fc9c4e" stroke-width="6"/>
 <ellipse cx="100" cy="91" rx="80" ry="25" fill="#fff5cb"/>
 <ellipse cx="100" cy="92" rx="70" ry="19" fill="#853132"/>
 <ellipse cx="96" cy="88" rx="57" ry="14" fill="#ffb935"/>
 ${repeat(6, (i) => circle(7, i % 2 ? "#4a9635" : "#e84632", 48 + 20 * i, 86 + 7 * Math.sin(i * 4)))}
 ${repeat(5, (i) => circle(5, ivory, 59 + i * 21, 136))}
`;
const supper = `
 <circle cx="100" cy="103" r="69" fill="#fff7da"/>
 <circle cx="100" cy="103" r="57" stroke="#317391" stroke-width="4" fill="none"/>
 <path d="M19 33V174M8 33V76Q20 88 30 76V33M184 35V174M184 34Q162 61 169 106H184" stroke="#ffe4a6" stroke-linecap="round" stroke-linejoin="round" stroke-width="7" fill="#ffe4a6"/>
 <g transform="translate(0 3)">${petals(9, 40, 9, "#f3a831")}${circle(20, "#df4739")}${circle(12, "#f9cc52")}</g>
 <path d="M94 74Q95 43 123 64Q114 78 94 74M113 90Q135 60 143 80Q132 96 113 90" fill="#318046"/>
`;
const motifs = {
  Casserole: casserole,
  "Dinner plate": supper,
  "Champagne cheers": cheers,
  Diya: diya,
  "Bow and arrow": bow,
  Pookalam: pookalam,
  "Easter eggs": eggs,
  Gulal: holi,
  "Dandiya sticks": dandiya,
  "Eid moon": crescent,
  "Durga eyes": durga,
  "Pongal pot": pot,
  Kite: kite,
  Rakhi: rakhi,
  Ganesha: ganesha,
  "Krishna flute": feather,
  Dhol: dhol,
  Bonfire: fire,
  Tricolour: flag,
  "Ashoka Chakra": emblem,
  "Golden Temple": temple,
  Marigold: flower,
  Daisy: daisy,
  "Golden sparkle": diamond,
  Lantern: lantern,
};
export const festivalAssets = Object.fromEntries(
  Object.entries(motifs).map(([name, svg]) => [name, svgURI(svg)]),
);
