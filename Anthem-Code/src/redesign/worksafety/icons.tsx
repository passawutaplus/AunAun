/** Line shield: the button on New Work and the words that point to it. */
export const ShieldIcon = ({ size = 22, w = 1.5 }: { size?: number; w?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l7.5 2.8v5.4c0 4.7-3.1 8-7.5 9.8-4.4-1.8-7.5-5.1-7.5-9.8V5.8z" />
    <path d="M8.8 12l2.3 2.3 4.2-4.5" />
  </svg>
);

/** The ⋯ menu's report flag (work/WorkMenu.tsx), filled so it is found at a glance. */
export const FLAG_PATH = "M5 21V4M5 4h12l-2 4 2 4H5";
export const FlagIcon = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={FLAG_PATH} />
  </svg>
);
