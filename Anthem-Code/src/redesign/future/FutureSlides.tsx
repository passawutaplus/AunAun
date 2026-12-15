/* Picture slides of the Future page: drawn examples, no real data (prototype "Future Feature", owner 2026-12-15). */
import { useRef, useState, type ReactNode } from "react";
import { BAHT } from "./baht";

export function JobsApply() {
  return (
    <>
      <div className="vis endr" aria-hidden="true">
        <div className="card apply pop" style={{ transitionDelay: ".12s" }}>
          <div className="aj">
            <span className="athumb">
              <i></i>
              <b></b>
            </span>
            <span>
              <span className="al">Applying to</span>
              <span className="at">Logo and CI for a café</span>
              <span className="ajs">Baan Roast · {BAHT}15k–25k</span>
            </span>
          </div>
          <div className="ah">
            <span>Pick from your profile</span>
            <b>3 picked</b>
          </div>
          <div className="aw">
            <span style={{ background: "#F4E3DF" }}>
              <i style={{ background: "#EE3D29" }}></i>
              <em>
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </em>
            </span>
            <span style={{ background: "#282929" }}>
              <i style={{ background: "#F2F2F0" }}></i>
              <em>
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </em>
            </span>
            <span style={{ background: "#DDE3E6" }}>
              <i style={{ background: "#2D5C8A", borderRadius: "50%" }}></i>
              <em>
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </em>
            </span>
            <span className="off" style={{ background: "#FFF1C9" }}>
              <i
                style={{
                  background: "#F29A1F",
                  borderRadius: "40% 60% 50% 50%",
                }}
              ></i>
              <em></em>
            </span>
          </div>
          <div className="ab">
            Send application
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </div>
        </div>
        <span className="sent pop" style={{ transitionDelay: ".6s" }}>
          <svg
            width="20"
            height="14"
            viewBox="0 0 26 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 8.5l4.5 4.5L15 3.5" />
            <path d="M11.5 12.5l.5.5L20.5 3.5" />
          </svg>
          Application sent to Baan Roast
        </span>
      </div>
    </>
  );
}

export function JobsChat() {
  return (
    <>
      <div className="vis chatv" aria-hidden="true">
        <div className="who pop" style={{ transitionDelay: ".1s" }}>
          <span className="av" style={{ background: "#6B4E3D", color: "#fff" }}>
            BR
          </span>
          <span>
            <b>Baan Roast</b>
          </span>
        </div>
        <div className="wref pop" style={{ transitionDelay: ".2s" }}>
          <span className="wref-i">
            <i></i>
          </span>
          <span>
            <small>Your work</small>
            <b>Riso print: Floating market</b>
          </span>
        </div>
        <span className="bub pop" style={{ transitionDelay: ".3s" }}>
          Loved your Riso work!
        </span>
        <span className="bub pop" style={{ transitionDelay: ".4s" }}>
          Could you do the logo and CI for our new café?
        </span>
        <span className="bub me pop" style={{ transitionDelay: ".52s" }}>
          Yes! Here&rsquo;s my quote.
        </span>
        <div className="quote pop" style={{ transitionDelay: ".66s" }}>
          <div className="qh">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="5" y="3" width="14" height="18" rx="2" />
              <path d="M9 8h6M9 12h6M9 16h3" />
            </svg>
            Quotation
          </div>
          <div className="qt">Logo and CI</div>
          <dl>
            <dt>Logo, 3 directions</dt>
            <dd>{BAHT}15,000</dd>
            <dt>CI guide</dt>
            <dd>{BAHT}10,000</dd>
            <dt>Delivery</dt>
            <dd>3 weeks</dd>
          </dl>
          <div className="qtot">
            <span>{BAHT}25,000</span>
            <span className="qbtn">Accept</span>
          </div>
        </div>
      </div>
    </>
  );
}

export function ShopProduct() {
  return (
    <>
      <div
        className="vis card pdp pop"
        style={{ transitionDelay: ".12s" }}
        aria-hidden="true"
      >
        <div className="pimg2">
          <span className="pb">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 3h12v18l-6-4-6 4z" />
            </svg>
          </span>
          <div className="art">
            <i></i>
          </div>
          <span className="pdots">
            <b></b>
            <b></b>
            <b></b>
          </span>
        </div>
        <div className="pbody">
          <div className="pseller">
            <span
              className="av"
              style={{ background: "#282929", color: "#fff" }}
            >
              PS
            </span>
            <span>
              <b>Ploy Studio</b>
            </span>
            <em title="View shop">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 9l1.5-5h13L20 9" />
                <path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
                <path d="M5.5 11.5V20h13v-8.5" />
                <path d="M10 20v-4.5h4V20" />
              </svg>
            </em>
          </div>
          <p className="ptitle">Riso print: Floating market</p>
          <p className="pspec">2-colour Riso · A3 · 200 gsm paper</p>
          <p className="pprice">
            <b>{BAHT}890</b>
            <small>Limited 30 · 12 left</small>
          </p>
          <div className="pinfo">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" />
              <circle cx="7" cy="18" r="1.6" />
              <circle cx="17" cy="18" r="1.6" />
            </svg>
            <span>
              <b>Ships in 3 days</b>
              <small>{BAHT}50 across Thailand, with tracking</small>
            </span>
          </div>
          <div className="pinfo">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
            <span>
              <b>Safe checkout</b>
              <small>The artist gets paid once you receive it</small>
            </span>
          </div>
          <div className="pcta">
            <span className="pc">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 12a8 8 0 1 1 3.5 6.6L4 20l1.3-3.6A8 8 0 0 1 4 12z" />
              </svg>
            </span>
            <span className="pbuy">Buy now</span>
          </div>
        </div>
      </div>
    </>
  );
}

const KINDS: ReadonlyArray<readonly [string, string, readonly string[]]> = [
  [
    "s1",
    "Original prints & posters",
    ["Riso", "Gicl\u00e9e", "Screen prints", "Letterpress", "Art posters"],
  ],
  [
    "s2",
    "Art toys & figures",
    ["Vinyl toys", "Resin figures", "Plush", "Small-run sets"],
  ],
  [
    "s3",
    "Handmade crafts",
    ["Ceramics", "Textiles", "Jewelry", "Woodwork", "Leather"],
  ],
  [
    "s4",
    "Digital files",
    ["Fonts", "Templates", "Brushes", "Presets", "Mockups"],
  ],
  ["s5", "Zines & books", ["Zines", "Art books", "Photo books", "Sketchbooks"]],
  ["s6", "Studio merch", ["Stickers", "Tote bags", "Tees", "Pins", "Patches"]],
];

/** Made by creatives only: the four kinds of work, then the list; a row opens to show what it covers (the first starts open). */
export function ShopMadeBy({ onToggle }: { onToggle?: () => void }) {
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]));
  const flip = (k: number) => {
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
    onToggle?.();
  };
  return (
    <>
      <div className="vis rare" aria-hidden="true">
        <span className="t1 pop" style={{ transitionDelay: "0.08s" }}>
          <i className="a1"></i>
          <b>1 of 1</b>
          <small>One-off pieces</small>
        </span>
        <span className="t2 pop" style={{ transitionDelay: "0.16s" }}>
          <i className="a2"></i>
          <i className="a2 b"></i>
          <i className="a2 c">
            <em>12/30</em>
          </i>
          <b>Limited</b>
          <small>Numbered editions</small>
        </span>
        <span className="t3 pop" style={{ transitionDelay: "0.24s" }}>
          <i className="a3"></i>
          <b>Pre-order</b>
          <small>Made after you order</small>
        </span>
        <span className="t4 pop" style={{ transitionDelay: "0.32s" }}>
          <svg
            className="a4"
            viewBox="0 0 80 50"
            fill="none"
            stroke="#EE3D29"
            strokeWidth="5"
            strokeLinecap="round"
          >
            <path d="M6 36c10-22 18-26 22-14s8 18 16 4 14-20 20-8 8 14 12 6" />
          </svg>
          <b>Commission</b>
          <small>Made just for you</small>
        </span>
      </div>
      <div className="vis card okl rare-next">
        <ul>
          {KINDS.map(([ic, name, tags], k) => (
            <li
              key={ic}
              className={open.has(k) ? "acc pop open" : "acc pop"}
              style={{ transitionDelay: `${(0.12 + k * 0.08).toFixed(2)}s` }}
            >
              <button
                type="button"
                className="acc-h"
                aria-expanded={open.has(k)}
                aria-controls={`fu-acc${k}`}
                onClick={() => flip(k)}
              >
                <span className={`ck sh ${ic}`} />
                <span>{name}</span>
                <svg
                  className="acc-ar"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 15l6-6 6 6" />
                </svg>
              </button>
              <div className="acc-b" id={`fu-acc${k}`}>
                <div>
                  <p>
                    {tags.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </p>
                </div>
              </div>
            </li>
          ))}
          <li className="no pop" style={{ transitionDelay: "0.60s" }}>
            <span className="ck">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </span>
            <span>No resale, mass-made or copied work</span>
          </li>
        </ul>
      </div>
    </>
  );
}

export function ShopOrders() {
  return (
    <>
      <div
        className="vis card tline pop"
        style={{ transitionDelay: ".1s" }}
        aria-hidden="true"
      >
        <ol>
          <li className="done">
            <span className="dot">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <span className="lb">Ordered</span>
          </li>
          <li className="done">
            <span className="dot">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <span className="lb">Packing</span>
          </li>
          <li className="now">
            <span className="dot">
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" />
                <circle cx="7" cy="18" r="1.6" />
                <circle cx="17" cy="18" r="1.6" />
              </svg>
            </span>
            <span className="lb">Shipping</span>
          </li>
          <li className="">
            <span className="dot"></span>
            <span className="lb">Delivered</span>
          </li>
        </ol>
      </div>
      <div className="vis card rows" aria-hidden="true">
        <div className="row pop" style={{ transitionDelay: ".15s" }}>
          <span className="big">
            {BAHT}890<small>total</small>
          </span>
          <span className="pic" style={{ background: "#E9E4DA" }}>
            <i style={{ background: "#EE3D29" }}></i>
          </span>
          <span>
            <span className="l red">New order</span>
            <span className="t">Floating market Riso print</span>
          </span>
        </div>
        <div className="row pop" style={{ transitionDelay: ".27s" }}>
          <span className="big">
            {BAHT}690<small>total</small>
          </span>
          <span className="pic" style={{ background: "#282929" }}>
            <i style={{ background: "#F2F2F0" }}></i>
          </span>
          <span>
            <span className="l">Paid · Receipt sent</span>
            <span className="t">Poster A2 Same Core</span>
          </span>
        </div>
        <div className="row pop" style={{ transitionDelay: ".39s" }}>
          <span className="big">
            {BAHT}180<small>total</small>
          </span>
          <span className="pic" style={{ background: "#F4E3DF" }}>
            <i style={{ background: "#EE3D29", borderRadius: "10px" }}></i>
          </span>
          <span>
            <span className="l">Shipped · Tracking added</span>
            <span className="t">Sticker set, 12 designs</span>
          </span>
        </div>
      </div>
      <div
        className="vis wallet pop"
        style={{ transitionDelay: ".5s" }}
        aria-hidden="true"
      >
        <div>
          <p className="wl">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1z" />
              <path d="M4 7l11-3v3" />
              <circle cx="16" cy="13.5" r="1.2" />
            </svg>
            Wallet
          </p>
          <p className="wb">{BAHT}12,450</p>
        </div>
        <span className="ww" title="Withdraw">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M7 17L17 7" />
            <path d="M8 7h9v9" />
          </svg>
        </span>
      </div>
    </>
  );
}

const SF_TABS = ["Shop", "Commission", "Reviews", "About"] as const;

/** Your own shop front: cover, name and numbers, then four tabs that slide by tap, arrow keys or a swipe. */
export function ShopFront() {
  const [at, setAt] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const x0 = useRef<number | null>(null);
  const go = (k: number, focus = false) => {
    setAt(k);
    if (focus) tabs.current[k]?.focus();
  };
  const panes: ReactNode[] = [
    <>
      <div className="sf-grid">
        <div className="sf-it pop" style={{ transitionDelay: "0.36s" }}>
          <div className="sf-im" style={{ background: "#E9E4DA" }}>
            <i
              style={{
                left: "24%",
                top: "14%",
                width: "52%",
                height: "72%",
                background: "linear-gradient(#EE3D29 64%,#282929 64%)",
                border: "4px solid #fff",
              }}
            ></i>
          </div>
          <div className="sf-t">Riso: Floating market</div>
          <div className="sf-p">
            {BAHT}890<small>12/30</small>
          </div>
        </div>
        <div className="sf-it pop" style={{ transitionDelay: "0.42s" }}>
          <div className="sf-im" style={{ background: "#282929" }}>
            <i
              style={{
                left: "20%",
                top: "16%",
                width: "60%",
                height: "68%",
                background: "#F2F2F0",
                borderRadius: "2px",
              }}
            ></i>
            <i
              style={{
                left: "34%",
                top: "36%",
                width: "32%",
                aspectRatio: 1,
                background: "#EE3D29",
                borderRadius: "50%",
              }}
            ></i>
          </div>
          <div className="sf-t">Screen print “Klong”</div>
          <div className="sf-p">
            {BAHT}1,200<small className="one">1 of 1</small>
          </div>
        </div>
        <div className="sf-it pop" style={{ transitionDelay: "0.48s" }}>
          <div className="sf-im" style={{ background: "#F1E7C9" }}>
            <i
              style={{
                left: "28%",
                top: "30%",
                width: "44%",
                height: "54%",
                background: "#282929",
                borderRadius: "2px 2px 8px 8px",
              }}
            ></i>
            <i
              style={{
                left: "38%",
                top: "16%",
                width: "24%",
                height: "18%",
                border: "3px solid #282929",
                borderBottom: 0,
                borderRadius: "12px 12px 0 0",
              }}
            ></i>
          </div>
          <div className="sf-t">Tote “Ploy”</div>
          <div className="sf-p">
            {BAHT}390<small>Pre-order</small>
          </div>
        </div>
        <div className="sf-it pop" style={{ transitionDelay: "0.54s" }}>
          <div className="sf-im" style={{ background: "#DDE3E6" }}>
            <i
              style={{
                left: "24%",
                top: "14%",
                width: "52%",
                height: "72%",
                background: "linear-gradient(#2D5C8A 58%,#EE3D29 58%)",
                border: "4px solid #fff",
              }}
            ></i>
          </div>
          <div className="sf-t">Riso: Night bus</div>
          <div className="sf-p">
            {BAHT}890<small>20/30</small>
          </div>
        </div>
        <div className="sf-it pop" style={{ transitionDelay: "0.60s" }}>
          <div className="sf-im" style={{ background: "#F4E3DF" }}>
            <i
              style={{
                left: "20%",
                top: "22%",
                width: "34%",
                aspectRatio: 1,
                background: "#EE3D29",
                borderRadius: "50%",
              }}
            ></i>
            <i
              style={{
                left: "46%",
                top: "44%",
                width: "34%",
                aspectRatio: 1,
                background: "#282929",
                borderRadius: "30%",
              }}
            ></i>
          </div>
          <div className="sf-t">Sticker set</div>
          <div className="sf-p">
            {BAHT}180<small>Limited 200</small>
          </div>
        </div>
        <div className="sf-it pop" style={{ transitionDelay: "0.66s" }}>
          <div className="sf-im" style={{ background: "#E9E4DA" }}>
            <i
              style={{
                left: "30%",
                top: "14%",
                width: "40%",
                height: "72%",
                background: "#F2F2F0",
                boxShadow: "3px 3px 0 #282929",
              }}
            ></i>
          </div>
          <div className="sf-t">Zine “Pak Khlong”</div>
          <div className="sf-p">
            {BAHT}250<small>Limited 100</small>
          </div>
        </div>
      </div>
    </>,
    <>
      <div className="sf-pd">
        <div className="sf-slot">
          <span>
            <b>2 of 5 slots</b> open this month
          </span>
          <span>
            <i></i>
            <i></i>
            <i className="off"></i>
            <i className="off"></i>
            <i className="off"></i>
          </span>
        </div>
        <div className="sf-pk">
          <span className="sf-pt" style={{ background: "#F4E3DF" }}>
            <i
              style={{
                left: "26%",
                top: "18%",
                width: "48%",
                height: "64%",
                borderRadius: "50% 50% 40% 40%",
                background: "#EE3D29",
              }}
            ></i>
          </span>
          <span>
            Portrait sketch<small>Line art · 5 days</small>
          </span>
          <em>{BAHT}1,500</em>
        </div>
        <div className="sf-pk on">
          <span className="sf-pt" style={{ background: "#E9E4DA" }}>
            <i
              style={{
                left: "22%",
                top: "14%",
                width: "56%",
                height: "72%",
                background: "linear-gradient(#EE3D29 60%,#282929 60%)",
                border: "3px solid #fff",
              }}
            ></i>
          </span>
          <span>
            Riso print in your story
            <small>2 colours · 30 copies · 10 days</small>
          </span>
          <em>{BAHT}4,500</em>
        </div>
        <div className="sf-pk">
          <span className="sf-pt" style={{ background: "#282929" }}>
            <i
              style={{
                left: "20%",
                top: "16%",
                width: "60%",
                height: "68%",
                background: "#F2F2F0",
              }}
            ></i>
            <i
              style={{
                left: "36%",
                top: "36%",
                width: "28%",
                aspectRatio: 1,
                borderRadius: "50%",
                background: "#EE3D29",
              }}
            ></i>
          </span>
          <span>
            Poster A2, 1 of 1<small>Screen print · 14 days</small>
          </span>
          <em>{BAHT}6,000</em>
        </div>
        <div className="sf-rq">Request a commission</div>
      </div>
    </>,
    <>
      <div className="sf-pd">
        <div className="sf-sum">
          <span className="sf-big">
            4.9<small>128 reviews</small>
          </span>
          <div className="sf-bars">
            <span>
              5
              <i>
                <b style={{ width: "86%" }}></b>
              </i>
            </span>
            <span>
              4
              <i>
                <b style={{ width: "10%" }}></b>
              </i>
            </span>
            <span>
              3
              <i>
                <b style={{ width: "3%" }}></b>
              </i>
            </span>
            <span>
              2
              <i>
                <b style={{ width: "1%" }}></b>
              </i>
            </span>
            <span>
              1
              <i>
                <b style={{ width: "0%" }}></b>
              </i>
            </span>
          </div>
        </div>
        <div className="sf-rv">
          <div className="sf-rh">
            <span
              className="av"
              style={{ background: "#2D5C8A", color: "#fff" }}
            >
              KT
            </span>
            <span>
              Kit T.<small>2 days ago</small>
            </span>
            <span className="sf-stars">★★★★★</span>
          </div>
          <p>
            The colours are even better in person. Packed so well, not a single
            bend.
          </p>
        </div>
        <div className="sf-rv">
          <div className="sf-rh">
            <span
              className="av"
              style={{ background: "#3E7A72", color: "#fff" }}
            >
              NP
            </span>
            <span>
              Nat P.<small>1 week ago</small>
            </span>
            <span className="sf-stars">★★★★★</span>
          </div>
          <p>
            Commissioned a poster for my café. Ploy sent sketches in chat and
            was quick to change things.
          </p>
        </div>
      </div>
    </>,
    <>
      <div className="sf-pd">
        <p className="sf-ab">
          Riso and screen prints about life on Bangkok canals. Small runs,
          printed by hand in my studio in Thonburi.
        </p>
        <div className="sf-rows">
          <span>
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            Based in<b>Bangkok</b>
          </span>
          <span>
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" />
              <circle cx="7" cy="18" r="1.6" />
              <circle cx="17" cy="18" r="1.6" />
            </svg>
            Ships in<b>2–4 days</b>
          </span>
          <span>
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12a8 8 0 1 1 3.5 6.6L4 20l1.3-3.6A8 8 0 0 1 4 12z" />
            </svg>
            Replies<b>within a day</b>
          </span>
          <span>
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
              <path d="M3.5 10h17M8 3v4M16 3v4" />
            </svg>
            On SAMECOR since<b>2026</b>
          </span>
        </div>
        <div className="sf-tags">
          <span>Riso</span>
          <span>Screen print</span>
          <span>Posters</span>
          <span>Zines</span>
          <span>Thai type</span>
        </div>
      </div>
    </>,
  ];
  return (
    <div className="vis card sf pop" style={{ transitionDelay: ".1s" }}>
      <div className="sf-cv" aria-hidden="true">
        <i
          style={{
            left: "-6%",
            top: "44%",
            width: "112%",
            height: "60%",
            background: "#282929",
          }}
        ></i>
        <i
          style={{
            left: "58%",
            top: "14%",
            width: "58px",
            height: "58px",
            borderRadius: "50%",
            background: "#EE3D29",
          }}
        ></i>
        <i
          style={{
            left: "16%",
            top: "26%",
            width: "70px",
            height: "10px",
            borderRadius: "5px",
            background: "#F2F2F0",
          }}
        ></i>
      </div>
      <div className="sf-hd" aria-hidden="true">
        <span className="sf-av">PS</span>
        <div className="sf-act">
          <span className="sf-fo">Follow</span>
          <span className="sf-ch">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12a8 8 0 1 1 3.5 6.6L4 20l1.3-3.6A8 8 0 0 1 4 12z" />
            </svg>
          </span>
        </div>
        <p className="sf-nm">
          Ploy Studio
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z" />
            <path
              d="M8.5 12.2l2.3 2.3 4.7-4.7"
              fill="none"
              stroke="#fff"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </p>
        <p className="sf-bio">Riso and screen prints · Bangkok</p>
        <div className="sf-stat">
          <span>
            <b>4.9 ★</b>Rating
          </span>
          <span>
            <b>320</b>Sold
          </span>
          <span>
            <b>1.2k</b>Followers
          </span>
        </div>
      </div>
      <div
        className="sf-tabs"
        role="tablist"
        aria-label="Ploy Studio"
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          go((at + d + 4) % 4, true);
        }}
      >
        {SF_TABS.map((t, k) => (
          <button
            key={t}
            ref={(el) => {
              tabs.current[k] = el;
            }}
            type="button"
            role="tab"
            id={`fu-sft${k}`}
            aria-controls={`fu-sfp${k}`}
            aria-selected={k === at}
            tabIndex={k === at ? 0 : -1}
            onClick={() => go(k)}
          >
            {t}
            {k === 1 ? <i className="sf-dot" aria-hidden="true" /> : null}
          </button>
        ))}
      </div>
      <div
        className="sf-vp"
        onPointerDown={(e) => {
          x0.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (x0.current == null) return;
          const dx = e.clientX - x0.current;
          x0.current = null;
          if (Math.abs(dx) > 40)
            go(Math.min(3, Math.max(0, at + (dx < 0 ? 1 : -1))));
        }}
      >
        <div
          className="sf-tr"
          style={{ transform: `translateX(${-25 * at}%)` }}
        >
          {panes.map((p, k) => (
            <div
              key={k}
              ref={(el) => {
                el?.toggleAttribute("inert", k !== at);
              }}
              className="sf-pn"
              role="tabpanel"
              id={`fu-sfp${k}`}
              aria-labelledby={`fu-sft${k}`}
              aria-hidden={k !== at ? true : undefined}
            >
              {p}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
