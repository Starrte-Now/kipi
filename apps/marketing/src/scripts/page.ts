import { one } from "./math.ts";
import { startMenu } from "./menu.ts";
import { startTheme } from "./theme.ts";

startTheme(matchMedia("(prefers-reduced-motion: reduce)").matches);
startMenu();
const nav = one(".lnav");
const shade = () => nav.classList.toggle("on", scrollY > 24);
addEventListener("scroll", shade, { passive: true });
shade();
