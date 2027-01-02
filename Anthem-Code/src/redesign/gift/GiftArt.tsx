/** The six gift drawings (design canvas, 2026-12-25). Decorative: the name is always written next to them. */
import type { ReactNode } from "react";
import type { GiftKey } from "./gifts";

const ART: Record<GiftKey, ReactNode> = {
  pencil: (
    <>
      <g transform="rotate(45 32 32)">
      <rect x="25" y="4" width="14" height="9" rx="3" fill="#EE3D29"/>
      <rect x="25" y="13" width="14" height="30" fill="#282929"/>
      <path d="M25 43h14l-7 16z" fill="#D9D9D5"/>
      <path d="M29.4 53h5.2L32 59z" fill="#282929"/>
      </g>
    </>
  ),
  coffee: (
    <>
      <path d="M12 24h34v18a13 13 0 0 1-13 13h-8a13 13 0 0 1-13-13z" fill="#282929"/>
      <path d="M46 29h4a7 7 0 0 1 0 15h-5" stroke="#282929" strokeWidth="4"/>
      <path d="M23 17c-3-4 3-6 0-10M34 17c-3-4 3-6 0-10" stroke="#EE3D29" strokeWidth="3" strokeLinecap="round"/>
    </>
  ),
  marker: (
    <>
      <g transform="rotate(30 32 32)">
      <rect x="23" y="20" width="18" height="38" rx="4" fill="#282929"/>
      <path d="M26 20h12v-8l-12 5z" fill="#EE3D29"/>
      <rect x="23" y="27" width="18" height="5" fill="#fff"/>
      </g>
    </>
  ),
  palette: (
    <>
      <path d="M32 8C17 8 6 18 6 32s11 24 24 24c5 0 6-4 4-7-3-5 0-9 6-9h8c6 0 10-4 10-10C58 17 47 8 32 8z" fill="#282929"/>
      <circle cx="19" cy="31" r="4" fill="#fff"/>
      <circle cx="26" cy="20" r="4" fill="#EE3D29"/>
      <circle cx="39" cy="19" r="4" fill="#BDBDB8"/>
      <circle cx="48" cy="28" r="4" fill="#fff"/>
    </>
  ),
  tablet: (
    <>
      <rect x="8" y="10" width="42" height="46" rx="6" fill="#282929"/>
      <rect x="13" y="15" width="32" height="36" rx="2" fill="#fff"/>
      <path d="M18 42c5-14 9 4 13-8s6-6 9-10" stroke="#EE3D29" strokeWidth="3" strokeLinecap="round"/>
      <path d="M57 14 43 40l-1 6 5-4 13-26z" fill="#282929" stroke="#fff" strokeWidth="1.5"/>
    </>
  ),
  studio: (
    <>
      <path d="M6 28 32 8l26 20v28H6z" fill="#282929"/>
      <rect x="14" y="32" width="15" height="13" fill="#fff"/>
      <rect x="36" y="32" width="14" height="24" fill="#EE3D29"/>
      <circle cx="46" cy="45" r="1.6" fill="#fff"/>
    </>
  ),
};

export default function GiftArt({ gift, size = 64 }: { gift: string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64" fill="none">
      {ART[gift as GiftKey] ?? null}
    </svg>
  );
}
