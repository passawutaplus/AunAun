/** @param {number} n */
const id = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
/** Made-up people. */
export const WHO = { buyer: id(1), nok: id(2), ton: id(3), ploy: id(4), admin: id(9) };
