// The site's mark, as the design canvas's Logo component draws it at rest: the lighthouse and its thirteen rays.
const MARK = [
  "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 120 120\"><defs><clipPath id=\"clip\"><circle cx=\"60\" cy=\"60\" r=\"56\"/></clipPath>",
  "<radialGradient id=\"sky\" cx=\"60\" cy=\"44\" r=\"56\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0\" stop-color=\"#3559E8\"/><stop offset=\".5\" stop-color=\"#17276A\"/>",
  "<stop offset=\"1\" stop-color=\"#0A1232\"/></radialGradient></defs><circle cx=\"60\" cy=\"60\" r=\"58.5\" fill=\"#0A1232\" stroke=\"#2E5BFF\" stroke-width=\"3\"/><g clip-path=\"url(#clip)\">",
  "<rect x=\"0\" y=\"0\" width=\"120\" height=\"120\" fill=\"url(#sky)\"/><polygon points=\"50.22,41.92 10.74,35.40 11.51,31.82\" fill=\"#C9D5FF\" opacity=\".6\"></polygon>",
  "<polygon points=\"50.94,39.77 25.10,28.97 26.05,26.93\" fill=\"#C9D5FF\" opacity=\".6\"></polygon><polygon points=\"52.12,37.84 19.50,14.68 21.75,11.79\" fill=\"#C9D5FF\" opacity=\".6\">",
  "</polygon><polygon points=\"53.71,36.23 35.22,15.19 36.97,13.77\" fill=\"#C9D5FF\" opacity=\".6\"></polygon>",
  "<polygon points=\"55.62,35.01 36.45,-0.11 39.74,-1.71\" fill=\"#C9D5FF\" opacity=\".6\"></polygon><polygon points=\"57.75,34.26 50.36,7.24 52.55,6.74\" fill=\"#C9D5FF\" opacity=\".6\">",
  "</polygon><polygon points=\"60.00,34.00 58.17,-5.97 61.83,-5.97\" fill=\"#C9D5FF\" opacity=\".6\"></polygon>",
  "<polygon points=\"62.25,34.26 67.45,6.74 69.64,7.24\" fill=\"#C9D5FF\" opacity=\".6\"></polygon><polygon points=\"64.38,35.01 80.26,-1.71 83.55,-0.11\" fill=\"#C9D5FF\" opacity=\".6\">",
  "</polygon><polygon points=\"66.29,36.23 83.03,13.77 84.78,15.19\" fill=\"#C9D5FF\" opacity=\".6\"></polygon>",
  "<polygon points=\"67.88,37.84 98.25,11.79 100.50,14.68\" fill=\"#C9D5FF\" opacity=\".6\"></polygon><polygon points=\"69.06,39.77 93.95,26.93 94.90,28.97\" fill=\"#C9D5FF\" opacity=\".6\">",
  "</polygon><polygon points=\"69.78,41.92 108.49,31.82 109.26,35.40\" fill=\"#C9D5FF\" opacity=\".6\"></polygon><circle cx=\"60\" cy=\"44\" r=\"7\" fill=\"#DCE4FF\" opacity=\".3\"></circle>",
  "<path d=\"M0 94 Q30 72 60 80 T120 82 V120 H0Z\" fill=\"#132257\"/><path d=\"M56.5 50 L63.5 50 L66 82 L54 82Z\" fill=\"#C9D5FF\"/>",
  "<polygon points=\"55.9,58 64.1,58 64.5,63 55.5,63\" fill=\"#2E5BFF\"/><polygon points=\"54.9,70 65.1,70 65.5,75 54.5,75\" fill=\"#2E5BFF\"/>",
  "<rect x=\"54.5\" y=\"48.4\" width=\"11\" height=\"1.8\" rx=\".6\" fill=\"#9DB2FF\"/><rect x=\"57\" y=\"40\" width=\"6\" height=\"8.4\" fill=\"#EEF2FF\"/>",
  "<path d=\"M55.8 40 L60 34.5 L64.2 40Z\" fill=\"#6C8BFF\"/><circle cx=\"60\" cy=\"33.6\" r=\"1\" fill=\"#9DB2FF\"/><rect x=\"58.6\" y=\"77\" width=\"2.8\" height=\"5\" rx=\"1.4\" fill=\"#16245E\"/>",
  "<path d=\"M0 104 Q34 86 66 94 T120 98 V120 H0Z\" fill=\"#0E1A47\"/></g></svg>",
].join("");

/** The mark as an address an `<img>` can load, for the pictures the site draws of itself. */
export const MARK_SRC = `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`;
