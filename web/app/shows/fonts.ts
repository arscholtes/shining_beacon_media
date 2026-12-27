// The shows' display faces beyond the site's own, loaded once for every page that draws a show's wordmark. None is preloaded,
// so a page fetches only the faces its wordmarks use.
import { Barlow_Condensed, Besley, Cinzel, Marcellus, Old_Standard_TT, Pinyon_Script } from "next/font/google";

const barlow = Barlow_Condensed({ weight: "700", subsets: ["latin"], variable: "--font-barlow", preload: false });
const pinyon = Pinyon_Script({ weight: "400", subsets: ["latin"], variable: "--font-pinyon", preload: false });
const cinzel = Cinzel({ weight: "600", subsets: ["latin"], variable: "--font-cinzel", preload: false });
const besley = Besley({ weight: "800", subsets: ["latin"], variable: "--font-besley", preload: false });
const marcellus = Marcellus({ weight: "400", subsets: ["latin"], variable: "--font-marcellus", preload: false });
const oldStandard = Old_Standard_TT({ weight: "400", subsets: ["latin"], variable: "--font-old-standard", preload: false });

/** The classes that make the faces' CSS variables available to the element that carries them. */
export const SHOW_FONTS = [barlow, pinyon, cinzel, besley, marcellus, oldStandard].map((f) => f.variable).join(" ");
