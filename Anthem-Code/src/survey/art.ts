/**
 * Flat graphic characters for the "คุณเป็นสายไหน" card (owner 2026-12-31: people, not icons).
 * One person per type, each with the thing that type cares about. Original drawings, brand colours only.
 */
const INK = "#2a2a2a";
const RED = "#e8432f";
const RED_D = "#c62f1d";
const CREAM = "#f6efe6";
const WHITE = "#ffffff";
const BLUSH = "#f39a8c";

type Look = {
  bg: string;
  skin: string;
  back?: string; // drawn behind the head (long hair)
  hair: string; // drawn over the head
  body: string; // clothes, drawn over the neck
  face?: string; // extras on the face (glasses, smudge)
  props: string; // things around the person, not clipped
};

const neck = (skin: string) => `<rect x="89" y="116" width="22" height="34" rx="8" fill="${skin}"/>`;
const shoulders = (fill: string) => `<path d="M34 214c2-44 30-66 66-66s64 22 66 66z" fill="${fill}"/>`;
const head = (skin: string) =>
  `<circle cx="67" cy="96" r="7" fill="${skin}"/><circle cx="133" cy="96" r="7" fill="${skin}"/><circle cx="100" cy="92" r="33" fill="${skin}"/>`;
const eyes = `<circle cx="88.5" cy="95" r="3.4" fill="${INK}"/><circle cx="111.5" cy="95" r="3.4" fill="${INK}"/>`;
const smile = `<path d="M91.5 106.5q8.5 7.5 17 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
const cheeks = `<ellipse cx="80" cy="104" rx="5.5" ry="3.4" fill="${BLUSH}" opacity=".55"/><ellipse cx="120" cy="104" rx="5.5" ry="3.4" fill="${BLUSH}" opacity=".55"/>`;
const sparkle = (x: number, y: number, s: number, fill: string) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-10c1.2 6 4 8.8 10 10-6 1.2-8.8 4-10 10-1.2-6-4-8.8-10-10 6-1.2 8.8-4 10-10z" fill="${fill}"/>`;
const heart = (x: number, y: number, s: number, fill: string) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 9C-6-.5-13-3-13-9.5A6.6 6.6 0 010-12a6.6 6.6 0 0113 2.5C13-3 6-.5 0 9z" fill="${fill}"/>`;

function draw(id: string, l: Look): string {
  const clip = `sv-c-${id}`;
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs><clipPath id="${clip}"><circle cx="100" cy="100" r="86"/></clipPath></defs><circle cx="100" cy="100" r="86" fill="${l.bg}"/><g clip-path="url(#${clip})">${l.back ?? ""}${neck(l.skin)}<g transform="translate(0 -8)">${l.body}</g>${head(l.skin)}${l.hair}${eyes}${smile}${cheeks}${l.face ?? ""}</g>${l.props}</svg>`;
}

export const ART: Record<string, string> = {
  // Seller: hair bun, red apron with a price tag, a little shop sign beside them.
  seller: draw("seller", {
    bg: "#fde3df",
    skin: "#f1c4a1",
    hair: `<circle cx="100" cy="52" r="13" fill="${INK}"/><path d="M66.5 94C64 66 80 56 100 56s36 10 33.5 38c-6-14-19-22-35-21-14 1-25 8-32 21z" fill="${INK}"/>`,
    body: `${shoulders(INK)}<path d="M76 158h48l8 56H68z" fill="${RED}"/><path d="M80 160 92 140M120 160 108 140" stroke="${RED}" stroke-width="4" stroke-linecap="round"/><rect x="88" y="172" width="24" height="16" rx="4" fill="${RED_D}"/>`,
    props: `<g transform="translate(150 52) rotate(14)"><path d="M-16-11h22l10 11-10 11h-22z" fill="${WHITE}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="4" cy="0" r="2.6" fill="${INK}"/><text x="-7" y="5" font-family="sans-serif" font-size="13" font-weight="700" fill="${RED}" text-anchor="middle">฿</text></g>${sparkle(44, 48, 0.8, RED)}`,
  }),

  // Collector: red beanie, cream hoodie, a shopping bag with a framed print.
  collector: draw("collector", {
    bg: CREAM,
    skin: "#c98b62",
    hair: `<path d="M66 88c0-26 15-38 34-38s34 12 34 38z" fill="${RED}"/><rect x="63" y="78" width="74" height="14" rx="7" fill="${RED_D}"/><circle cx="100" cy="47" r="8" fill="${RED_D}"/>`,
    body: `${shoulders("#efe3d3")}<path d="M84 150q16 14 32 0" fill="none" stroke="#d9c7b0" stroke-width="5" stroke-linecap="round"/><path d="M70 160 128 214" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
    props: `<g transform="translate(150 150)"><path d="M-20-12h40l-3 34h-34z" fill="${RED}"/><path d="M-9-12v-6a9 9 0 0118 0v6" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/><rect x="-10" y="-4" width="20" height="16" rx="2" fill="${WHITE}"/><circle cx="0" cy="4" r="4.5" fill="${INK}"/></g>${sparkle(46, 60, 0.75, RED)}`,
  }),

  // Maker: red beret, striped top, paintbrush, palette with paint.
  maker: draw("maker", {
    bg: "#ffeccb",
    skin: "#f6d2b8",
    hair: `<path d="M67 98c-3-22 11-36 33-36s36 14 33 36c-5-12-17-18-33-18s-28 6-33 18z" fill="#5a3b2a"/><ellipse cx="94" cy="64" rx="38" ry="13" transform="rotate(-10 94 64)" fill="${RED}"/><circle cx="92" cy="50" r="4" fill="${RED_D}"/>`,
    body: `${shoulders(WHITE)}<path d="M30 168h140M30 182h140M30 196h140M30 210h140" stroke="${INK}" stroke-width="6"/><path d="M86 150q14 10 28 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
    props: `<g transform="translate(150 64) rotate(35)"><rect x="-3" y="-26" width="6" height="34" rx="3" fill="${INK}"/><rect x="-4" y="6" width="8" height="7" fill="#b9b9b9"/><path d="M-4 13h8c0 8-2 12-4 14-2-2-4-6-4-14z" fill="${RED}"/></g><g transform="translate(48 156) rotate(-12)"><path d="M0-20c14 0 24 8 24 18 0 6-6 6-10 4-4-2-8 2-6 6 2 5-2 8-8 8-14 0-24-8-24-18s10-18 24-18z" fill="#e9c79b" stroke="${INK}" stroke-width="2.5"/><circle cx="-12" cy="-6" r="3.6" fill="${RED}"/><circle cx="-2" cy="-12" r="3.6" fill="${INK}"/><circle cx="10" cy="-8" r="3.6" fill="#3d7bd9"/><circle cx="-12" cy="6" r="3.6" fill="#f2b632"/></g>`,
  }),

  // Supporter: curly hair, red sweater, hugging a big heart.
  supporter: draw("supporter", {
    bg: "#fde3df",
    skin: "#e0a983",
    hair: `<g fill="#3a2a22"><circle cx="70" cy="84" r="11"/><circle cx="74" cy="69" r="12"/><circle cx="86" cy="59" r="12"/><circle cx="100" cy="55" r="12"/><circle cx="114" cy="59" r="12"/><circle cx="126" cy="69" r="12"/><circle cx="130" cy="84" r="11"/><circle cx="92" cy="66" r="10"/><circle cx="108" cy="66" r="10"/></g>`,
    body: `${shoulders(RED)}<path d="M86 150q14 10 28 0" fill="none" stroke="${RED_D}" stroke-width="5" stroke-linecap="round"/>${heart(100, 182, 2.2, WHITE)}${heart(100, 182, 1.7, RED_D)}`,
    props: `${heart(152, 56, 0.95, RED)}${heart(46, 70, 0.7, RED)}${sparkle(160, 98, 0.6, RED)}`,
  }),

  // Connector: short hair, dark jacket, two chat bubbles.
  community: draw("community", {
    bg: "#e4efe8",
    skin: "#b97a52",
    hair: `<path d="M67 92c-5-26 13-40 35-38 22 2 36 16 31 38-7-12-20-18-36-16-14 1-24 6-30 16z" fill="${INK}"/>`,
    body: `${shoulders(INK)}<path d="M88 148 100 166 112 148z" fill="${RED}"/><path d="M82 152 100 190 118 152" fill="none" stroke="#4a4a4a" stroke-width="4" stroke-linejoin="round"/>`,
    props: `<g transform="translate(150 58)"><path d="M-20-14h40a6 6 0 016 6v16a6 6 0 01-6 6h-24l-10 9v-9h-6a6 6 0 01-6-6v-16a6 6 0 016-6z" fill="${WHITE}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="-9" cy="0" r="2.8" fill="${INK}"/><circle cx="0" cy="0" r="2.8" fill="${INK}"/><circle cx="9" cy="0" r="2.8" fill="${INK}"/></g><g transform="translate(46 70)"><path d="M-18-12h36a6 6 0 016 6v12a6 6 0 01-6 6h-6v8l-9-8h-21a6 6 0 01-6-6v-12a6 6 0 016-6z" fill="${RED}"/>${heart(0, -1, 0.5, WHITE)}</g>`,
  }),

  // Art Lover: long hair, round glasses, cream top, looking at a framed piece.
  viewer: draw("viewer", {
    bg: CREAM,
    skin: "#edbb95",
    back: `<path d="M63 100c-4-34 14-50 37-50s41 16 37 50l4 44c-13 7-24 2-28-8H87c-4 10-15 15-28 8z" fill="#6b4630"/>`,
    hair: `<path d="M67 90c3-22 17-32 35-32 17 0 29 10 31 28-12-11-28-14-44-10-9 2-16 7-22 14z" fill="#6b4630"/>`,
    body: `${shoulders("#e9c79b")}<rect x="84" y="144" width="32" height="14" rx="7" fill="#d9b483"/>`,
    face: `<g fill="none" stroke="${INK}" stroke-width="2.6"><circle cx="88.5" cy="95" r="9"/><circle cx="111.5" cy="95" r="9"/><path d="M97.5 95h5M79.5 93l-11-3M120.5 93l11-3"/></g>`,
    props: `<g transform="translate(150 146) rotate(6)"><rect x="-22" y="-26" width="44" height="52" rx="3" fill="${INK}"/><rect x="-16" y="-20" width="32" height="40" fill="${WHITE}"/><circle cx="0" cy="-2" r="9" fill="${RED}"/><path d="M-16 20 -4 8 4 14 16 2v18z" fill="#e9c79b"/></g>${sparkle(48, 56, 0.85, RED)}${sparkle(160, 98, 0.5, INK)}`,
  }),
};
