import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type SVGProps } from "react";
import { tw } from "../text/work";
import { ts } from "../text/workSafety";
import { FLAG_PATH } from "./icons";

/**
 * The six pictures of the work-safety popup (400 × 420), all drawn here: one made-up artwork travels through them,
 * never a member's work. Each part plays once when its slide is in place (work-safety.css `.wsm-*`), 3 s at most.
 */
const INK = "#282929";
const RED = "#EE3D29";
const after = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

/** The artwork, once per popup; the pictures below point to it. */
export const SafetyArt = () => (
  <svg className="ws-defs" width="0" height="0" aria-hidden="true">
    <symbol id="ws-artwork" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="500" fill="#F3E3C7" />
      <circle cx="262" cy="172" r="104" fill="#F0684F" />
      <path d="M0 262C70 214 132 226 196 268s140 40 204-6v238H0z" fill="#8FB3A5" />
      <path d="M0 330c82-52 158-30 226 12s120 34 174 8v150H0z" fill="#2F5E5B" />
      <path d="M168 500c-34-44 74-62 46-104-16-26-58-26-50-58 34 24 94 24 112 62 22 46-52 56-38 100z" fill="#F3E3C7" />
      <path
        d="M62 330V196M62 262c-30-4-40-26-36-48 24 4 38 22 36 48zM62 236c26-4 36-22 32-44-22 4-34 20-32 44z"
        stroke="#1D3A3A"
        strokeWidth="6"
        fill="#1D3A3A"
        strokeLinecap="round"
      />
      <path d="M118 118q14-16 28 0 14-16 28 0M176 84q10-12 20 0 10-12 20 0" fill="none" stroke="#1D3A3A" strokeWidth="5" strokeLinecap="round" />
    </symbol>
  </svg>
);

const Pic = ({ children }: { children: ReactNode }) => (
  <svg aria-hidden="true" viewBox="0 0 400 420" preserveAspectRatio="xMidYMid meet" fill={INK}>
    {children}
  </svg>
);

const T = ({ x, y, s, children, ...rest }: { x: number; y: number; s: number; children: ReactNode } & SVGProps<SVGTextElement>) => (
  <text x={x} y={y} fontSize={s} {...rest}>
    {children}
  </text>
);

function Art({ x, y, w, h, r = 10 }: { x: number; y: number; w: number; h: number; r?: number }) {
  const id = `ws-c${useId().replace(/:/g, "")}`;
  return (
    <>
      <clipPath id={id}>
        <rect x={x} y={y} width={w} height={h} rx={r} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <use href="#ws-artwork" x={x} y={y} width={w} height={h} />
      </g>
    </>
  );
}

/** Shortens `text` until `el` is at most `max` wide (ends in "…"); gives the width it ended with. */
function fitText(el: SVGTextElement, make: (name: string) => string, name: string, max: number): number {
  const chars = [...name];
  el.textContent = make(name);
  // No text measuring outside a browser (tests).
  if (!el.getComputedTextLength) return 0;
  while (chars.length > 1 && el.getComputedTextLength() > max) {
    chars.pop();
    el.textContent = make(`${chars.join("")}…`);
  }
  return el.getComputedTextLength();
}

/** Runs `fit` now and once more when the web fonts are in (their letters are wider or narrower). */
function useFit(fit: () => void, key: string) {
  useLayoutEffect(() => {
    let on = true;
    fit();
    void document.fonts?.ready.then(() => {
      if (on) fit();
    });
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fit` only reads refs and `key`
  }, [key]);
}

/** "© username" on the first picture; the pill is as wide as the name needs, up to the shield's width. */
function NamePill({ name }: { name: string }) {
  const g = useRef<SVGGElement>(null);
  useFit(() => {
    const text = g.current?.querySelector("text");
    const pill = g.current?.querySelector("rect");
    if (!text || !pill) return;
    const wide = Math.max(112, fitText(text, (n) => `© ${n}`, name, 236) + 48);
    pill.setAttribute("x", String(200 - wide / 2));
    pill.setAttribute("width", String(wide));
  }, name);
  return (
    <g ref={g} className="wsm-pop" style={after(0.9)}>
      <rect x="126" y="334" width="148" height="44" rx="22" fill={INK} />
      <text x="200" y="362" fontSize="17" fill="#fff" textAnchor="middle" />
    </g>
  );
}

/** The line a work's page shows under the work: "All rights reserved · © username". */
function RightsLine({ name }: { name: string }) {
  const ref = useRef<SVGTextElement>(null);
  const words = tw("wnAllRights");
  useFit(() => {
    if (ref.current) fitText(ref.current, (n) => `${words} · © ${n}`, name, 264);
  }, `${words} ${name}`);
  return <text ref={ref} x="200" y="266" fontSize="15" fill="#4A4A4A" textAnchor="middle" />;
}

const SHIELD = "M200 52l126 46v98c0 86-54 142-126 174-72-32-126-88-126-174V98z";

export const OwnPicture = ({ name }: { name: string }) => (
  <Pic>
    <path className="wsm-fade" d={SHIELD} fill="#fff" />
    <clipPath id="ws-shield">
      <path d="M200 70l110 40v86c0 75-47 124-110 153-63-29-110-78-110-153v-86z" />
    </clipPath>
    <g className="wsm-rise" style={after(0.25)}>
      <g clipPath="url(#ws-shield)">
        <use href="#ws-artwork" x="80" y="62" width="240" height="300" />
      </g>
    </g>
    <path className="wsm-draw" style={after(0.1)} d={SHIELD} pathLength={1} fill="none" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    <NamePill name={name} />
  </Pic>
);

/** "Save image", then a red line drawn through it, as long as the word. */
function StruckWord({ x, y, word }: { x: number; y: number; word: string }) {
  const text = useRef<SVGTextElement>(null);
  const line = useRef<SVGPathElement>(null);
  useFit(() => {
    line.current?.setAttribute("d", `M${x - 5} ${y - 5}h${(text.current?.getComputedTextLength?.() ?? 50) + 10}`);
  }, word);
  return (
    <>
      <g className="wsm-fade" style={after(1.1)}>
        <text ref={text} x={x} y={y} fontSize="17">
          {word}
        </text>
      </g>
      <path ref={line} className="wsm-draw" style={after(1.5)} pathLength={1} stroke={RED} strokeWidth="2.6" strokeLinecap="round" />
    </>
  );
}

export const NoSavePicture = () => (
  <Pic>
    <g className="wsm-rise">
      <Art x={84} y={54} w={232} h={290} r={12} />
    </g>
    <circle className="wsm-ring" style={after(0.5)} cx="176" cy="206" r="44" fill="none" stroke="#fff" strokeWidth="3" />
    <circle className="wsm-pop" style={after(0.45)} cx="176" cy="206" r="15" fill="#fff" />
    <g className="wsm-pop" style={after(1)}>
      <rect x="196" y="226" width="172" height="112" rx="18" fill="#fff" />
      <T x={216} y={261} s={15} fill="#9A9A97">
        {ts("saveOpen")}
      </T>
      <path d="M212 280h140" stroke="#ECECEA" />
    </g>
    <StruckWord x={216} y={312} word={ts("saveSave")} />
    <g className="wsm-pop" style={after(1.9)}>
      <circle cx="342" cy="306" r="13" fill={RED} />
      <path d="M337 301l10 10M347 301l-10 10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </g>
  </Pic>
);

export const CopiesPicture = () => (
  <Pic>
    <g className="wsm-left">
      <rect x="30" y="66" width="162" height="226" rx="16" fill="#fff" />
      <Art x={40} y={76} w={142} h={178} />
      <T x={111} y={278} s={14} textAnchor="middle">
        {ts("copyYours")}
      </T>
    </g>
    <g className="wsm-right" style={after(0.2)}>
      <rect x="208" y="66" width="162" height="226" rx="16" fill="#fff" />
      <g style={{ filter: "saturate(.45) brightness(1.08)" }}>
        <Art x={218} y={76} w={142} h={178} />
      </g>
      <T x={289} y={278} s={14} textAnchor="middle" fill="#6B6B68">
        {ts("copyNew")}
      </T>
    </g>
    <rect className="wsm-scan" style={after(0.8)} x="30" y="72" width="340" height="5" rx="3" fill={RED} />
    <g className="wsm-fade" style={after(1.7)} fill="none" stroke={RED} strokeWidth="2.5">
      <path d="M133 137H311M96 222H274" strokeDasharray="2 7" strokeLinecap="round" />
      <g fill="#fff">
        <circle cx="133" cy="137" r="8" />
        <circle cx="311" cy="137" r="8" />
        <circle cx="96" cy="222" r="8" />
        <circle cx="274" cy="222" r="8" />
      </g>
    </g>
    <g className="wsm-pop" style={after(2.2)}>
      <rect x="96" y="318" width="208" height="52" rx="26" fill={INK} />
      <path d="M130 350h20M133 350v-9a7 7 0 0 1 14 0v9M138 354.5h4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="149" cy="333" r="5" fill={RED} />
      <T x={164} y={350} s={16} fill="#fff">
        {ts("copySent")}
      </T>
    </g>
  </Pic>
);

/** The steps as they look on a work's page: the work, its ⋯ button, the menu with the flag. */
export const ReportPicture = () => (
  <Pic>
    <g className="wsm-rise">
      <rect x="62" y="40" width="276" height="308" rx="26" fill="#fff" />
      <Art x={78} y={56} w={244} h={126} r={14} />
      <T x={86} y={219} s={16}>
        {ts("repFound")}
      </T>
    </g>
    <g className="wsm-press" style={after(0.7)}>
      <circle cx="298" cy="213" r="20" fill="#F2F2F0" />
      <circle cx="290" cy="213" r="2.5" />
      <circle cx="298" cy="213" r="2.5" />
      <circle cx="306" cy="213" r="2.5" />
    </g>
    <circle className="wsm-ring" style={after(0.8)} cx="298" cy="213" r="23" fill="none" stroke={INK} strokeWidth="2" />
    <g className="wsm-pop" style={after(1.3)}>
      <rect x="78" y="242" width="244" height="42" rx="21" fill="#F2F2F0" />
      <g transform="translate(94 252) scale(.92)" fill="none" stroke="#6B6B68" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M4 4l16 16" />
      </g>
      <T x={128} y={269} s={16} fill="#6B6B68">
        {tw("wkHide")}
      </T>
      <rect x="78" y="292" width="244" height="42" rx="21" fill="#F2F2F0" />
    </g>
    <g className="wsm-fade" style={after(1.9)}>
      <rect x="78" y="292" width="244" height="42" rx="21" fill={INK} />
      <g transform="translate(94 302) scale(.92)" fill="#fff" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={FLAG_PATH} />
      </g>
      <T x={128} y={319} s={16} fill="#fff">
        {tw("wkReport")}
      </T>
    </g>
    <g className="wsm-pop" style={after(2.4)}>
      <rect x="118" y="362" width="164" height="42" rx="21" fill="#fff" />
      <path d="M138 383l5 5 9-10" fill="none" stroke={RED} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <T x={162} y={389} s={15}>
        {ts("repSent")}
      </T>
    </g>
  </Pic>
);

const Bot = ({ x, c, s }: { x: number; c: string; s: number }) => (
  <g transform={`translate(${x} 256)`}>
    <g className="wsm-left" style={after(s)}>
      <path d="M26 0v-14" stroke={c} strokeWidth="4" strokeLinecap="round" />
      <circle cx="26" cy="-17" r="5" fill={c} />
      <rect width="52" height="42" rx="13" fill={c} />
      <circle cx="17" cy="20" r="5" fill="#fff" />
      <circle cx="35" cy="20" r="5" fill="#fff" />
      <rect x="9" y="48" width="34" height="22" rx="8" fill={c} />
    </g>
  </g>
);

export const BotsPicture = () => (
  <Pic>
    <g className="wsm-rise">
      <Art x={232} y={92} w={140} h={176} r={12} />
    </g>
    <path className="wsm-fade" d="M20 330h360" stroke="#C8C8C5" strokeWidth="2" />
    <Bot x={24} c="#8A8A87" s={0.3} />
    <Bot x={96} c="#4A4A4A" s={0.5} />
    <g className="wsm-rise" style={after(0.8)}>
      <path d="M180 330V196M366 330V290" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M180 300H366" stroke={INK} strokeWidth="7" />
    </g>
    <g className="wsm-pop" style={after(1.3)}>
      <circle cx="180" cy="172" r="38" fill={RED} />
      <path d="M162 172h36" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    </g>
  </Pic>
);

export const RightsPicture = ({ name }: { name: string }) => (
  <Pic>
    <g className="wsm-rise">
      <rect x="50" y="48" width="300" height="324" rx="28" fill="#fff" />
      <Art x={68} y={66} w={264} h={164} r={16} />
    </g>
    <g className="wsm-fade" style={after(0.7)}>
      <RightsLine name={name} />
    </g>
    <g className="wsm-pop" style={after(1.3)}>
      <rect x="92" y="296" width="216" height="52" rx="26" fill={INK} />
      <T x={200} y={328} s={17} fill="#fff" textAnchor="middle">
        {ts("rightsAsk")}
      </T>
    </g>
  </Pic>
);
