import { FilesIcon, House, Tray } from "@phosphor-icons/react";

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

/**
 * On a phone New is in the middle of the bar, in reach of a thumb. The other places open from the account's corner.
 */
export const PHONE_PLACES = [
  { ...PLACES[0], icon: House },
  { ...PLACES[1], icon: Tray },
  "new",
  { ...PLACES[2], icon: FilesIcon },
] as const;

/** Narrower than this, the bar has no room for its longest place. */
export const NARROW = "(max-width: 1080px)";
