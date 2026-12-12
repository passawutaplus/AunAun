import { FieldInfo } from "../upload/FieldInfo";
import { enLang, u, type UIKey } from "../text/ui";

const STEPS: [UIKey, UIKey][] = [
  ["rtHowS1", "rtHowD1"],
  ["rtHowS2", "rtHowD2"],
  ["rtHowS3", "rtHowD3"],
  ["rtHowS4", "rtHowD4"],
];

/**
 * (i) beside "Start from" on Locations (owner 2026-12-12): replaces the "Pick 2 or more venues…" line with a sheet
 * that shows how a route is made, with a short looping animation (pins picked → route drawn).
 */
export default function RouteInfo() {
  return (
    <FieldInfo title={u("rtHowTitle")}>
      <div className="rt-anim" aria-hidden="true">
        <svg viewBox="0 0 280 140" width="100%" height="140">
          <path className="rt-road" d="M10 110 C 70 100, 90 40, 150 50 S 240 100, 270 30" />
          <path className="rt-line rt-line-a" d="M60 92 L140 48" />
          <path className="rt-line rt-line-b" d="M140 48 L228 82" />
          <g className="rt-me">
            <circle cx="30" cy="112" r="7" />
            <circle cx="30" cy="112" r="14" className="rt-pulse" />
          </g>
          {[
            [60, 92, 1, "a"],
            [140, 48, 2, "b"],
            [228, 82, 3, "c"],
          ].map(([x, y, n, k]) => (
            <g key={n} className={`rt-pin rt-pin-${k}`} transform={`translate(${x} ${y})`}>
              <circle r="13" />
              <text y="4.5" textAnchor="middle">
                {n}
              </text>
            </g>
          ))}
          <g className="rt-tap" transform="translate(0 0)">
            <circle r="9" />
          </g>
        </svg>
      </div>
      <ol className="up-info-steps rt-steps">
        {STEPS.map(([s, d]) => (
          <li key={s}>
            <span>
              <b lang={enLang()}>{u(s)}</b>
              <span className="rt-d">{u(d)}</span>
            </span>
          </li>
        ))}
      </ol>
    </FieldInfo>
  );
}
