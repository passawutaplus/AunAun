import { create } from "zustand";
import type { TileWork } from "./WorkTile";

/** Quick view of a work (phones: press and hold a card). `list` is the grid the card sits in, so a swipe goes to its neighbours. */
type PeekState = {
  list: readonly TileWork[];
  index: number | null;
  open: (list: readonly TileWork[], id: string) => void;
  step: (delta: 1 | -1) => void;
  close: () => void;
};

export const usePeek = create<PeekState>((set, get) => ({
  list: [],
  index: null,
  open: (list, id) => {
    const index = list.findIndex((w) => w.id === id);
    if (index >= 0) set({ list, index });
  },
  step: (delta) => {
    const { list, index } = get();
    if (index === null) return;
    const next = index + delta;
    if (next >= 0 && next < list.length) set({ index: next });
  },
  close: () => set({ index: null }),
}));

/** How long a finger stays down before the quick view opens. */
export const PEEK_HOLD_MS = 450;
/** Two taps within this time (ms) like the work. */
export const DOUBLE_TAP_MS = 280;
/** A swipe longer than this (px) steps to the next work. */
export const PEEK_SWIPE_PX = 70;
