/**
 * The places in the bar, in order, and the ones the number keys count. The bar painted before the app runs has the same
 * (Frame.tsx), and so has the Worker's own page (apps/worker/src/auth/pages.ts).
 */
export const PLACES = [
  { to: "/", label: "Home" },
  { to: "/today", label: "Needs you" },
  { to: "/files", label: "Files" },
  { to: "/diary", label: "Diary" },
  { to: "/secrets", label: "Passwords and IDs" },
] as const;

/** On a phone, in reach of a thumb with Find and New beside them. The other places open from the account's corner. */
export const PHONE_PLACES = [PLACES[0], PLACES[1], PLACES[2]] as const;

/** Narrower than this, the bar has no room for its longest place. */
export const NARROW = "(max-width: 1080px)";
