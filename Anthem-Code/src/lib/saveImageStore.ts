import { create } from "zustand";

export type SaveMenu = {
  /** The picture as it is on the page (its stored address or the optimizer's). */
  src: string;
  x: number;
  y: number;
  /** Opened by a finger: a box in the middle of the screen instead of a menu at the pointer. */
  touch: boolean;
  /** The link the picture sits in, so a right-click still offers a new tab. */
  href: string | null;
};
export type SaveNote = "busy" | "saved" | "failed";

type State = {
  menu: SaveMenu | null;
  note: SaveNote | null;
  open: (menu: SaveMenu) => void;
  close: () => void;
  say: (note: SaveNote | null) => void;
};

/** "Save image" on artwork: opened by lib/imageGuard.ts, drawn by redesign/work/SaveImageMenu.tsx. */
export const useSaveImage = create<State>((set) => ({
  menu: null,
  note: null,
  open: (menu) => set({ menu, note: null }),
  close: () => set({ menu: null }),
  say: (note) => set({ note }),
}));
