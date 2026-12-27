// The photo behind each section tab's pages, the tint it is drawn in, the tab's accent, and the photo's credit.
// Each photo is our own copy of a public-domain or CC0 picture, 1600 wide, in public/; officials' portraits never are.

export type Credit = { title: string; by: string; license: "public domain" | "CC0"; href: string };
/** A section's backdrop; `path` is where it starts and `tab` the header link it underlines. */
export type Backdrop = { path: string; tab: string; photo: string; tint: string; accent: string; credit: Credit };

const LINCOLN: Credit = {
  title: "Lincoln statue, east view, detail", by: "Mark Schara, Historic American Buildings Survey, Library of Congress, 1995", license: "public domain",
  href: "https://www.loc.gov/pictures/item/dc0472.photos.029162p/",
};
const COMMONS = "https://commons.wikimedia.org/wiki/File:";

/** Home's backdrop, which every page outside a section tab draws too. */
export const HOME: Backdrop = { path: "/", tab: "/", photo: "/lincoln.jpg", tint: "#1B3BB5", accent: "#2E5BFF", credit: LINCOLN };

/** The section tabs' backdrops. The War Monitor, a station inside World, has its own and underlines World's tab. */
export const BACKDROPS: Backdrop[] = [
  { path: "/floor", tab: "/floor", photo: "/backdrops/floor.jpg", tint: "#1172B8", accent: "#4FB3F2",
    credit: { title: "United States Capitol, west front", by: "Architect of the Capitol", license: "public domain", href: `${COMMONS}United_States_Capitol_west_front_edit2.jpg` } },
  { path: "/white-house", tab: "/white-house", photo: "/backdrops/white-house.jpg", tint: "#40527C", accent: "#C9D3EA",
    credit: { title: "North façade of the White House", by: "Nishkid64", license: "public domain", href: `${COMMONS}North_Fa%C3%A7ade_White_House.JPG` } },
  { path: "/courts", tab: "/courts", photo: "/backdrops/courts.jpg", tint: "#6B4F14", accent: "#E2B654",
    credit: { title: "The Supreme Court at dusk", by: "Noclip", license: "public domain", href: `${COMMONS}Supreme_Court_Front_Dusk.jpg` } },
  { path: "/statehouse", tab: "/statehouse", photo: "/backdrops/statehouse.jpg", tint: "#4A3A9A", accent: "#B49CFF",
    credit: { title: "Indianapolis and the Indiana State House from the air", by: "Carol M. Highsmith, Library of Congress", license: "public domain",
      href: `${COMMONS}Aerial_view_of_Indianapolis,_Indiana,_with_a_focus_on_the_Indiana_State_House,_as_the_state%27s_capitol_building_is_known.jpg` } },
  { path: "/world/war-monitor", tab: "/world", photo: "/backdrops/war-monitor.jpg", tint: "#0E6B62", accent: "#3FE6D0",
    credit: { title: "The Pentagon from the air, May 15, 2023", by: "Air Force Staff Sgt. John Wright, U.S. Department of Defense", license: "public domain",
      href: `${COMMONS}An_aerial_view_of_the_Pentagon,_Washington,_D.C.,_May_15,_2023.jpg` } },
  // Violet measures 3.9:1 on the ground, so the accent is only ever an underline or a rule, never text.
  { path: "/world", tab: "/world", photo: "/backdrops/world.jpg", tint: "#5A23D6", accent: "#8B3DFF",
    credit: { title: "CIA Memorial Wall", by: "Central Intelligence Agency, 2011", license: "public domain", href: `${COMMONS}CIA_Memorial_Wall_-_Flickr_-_The_Central_Intelligence_Agency_(3).jpg` } },
  { path: "/shows", tab: "/shows", photo: "/backdrops/shows.jpg", tint: "#8A2A7C", accent: "#E86BD3",
    credit: { title: "NBC microphone used for Franklin Roosevelt's fireside chats", by: "Daderot, National Museum of American History", license: "CC0",
      href: `${COMMONS}NBC_microphone_used_for_Franklin_Roosevelt%27s_fireside_chats_-_National_Museum_of_American_History_-_DSC06299.JPG` } },
  { path: "/backstage", tab: "/shows", photo: "/backdrops/shows.jpg", tint: "#8A2A7C", accent: "#E86BD3",
    credit: { title: "NBC microphone used for Franklin Roosevelt's fireside chats", by: "Daderot, National Museum of American History", license: "CC0",
      href: `${COMMONS}NBC_microphone_used_for_Franklin_Roosevelt%27s_fireside_chats_-_National_Museum_of_American_History_-_DSC06299.JPG` } },
  { path: "/wiki", tab: "/wiki", photo: "/lincoln.jpg", tint: "#7D6E4C", accent: "#C9B57E", credit: LINCOLN },
  { path: "/explainers", tab: "/explainers", photo: "/backdrops/explainers.jpg", tint: "#17704A", accent: "#4FD08F",
    credit: { title: "Constitution of the United States, page 1", by: "Constitutional Convention; National Archives", license: "public domain",
      href: `${COMMONS}Constitution_of_the_United_States,_page_1.tif` } },
];

const within = (path: string, start: string) => path === start || path.startsWith(`${start}/`);

/** Returns the backdrop for a page: the longest section path it is within, or Home's. */
export function backdropFor(path: string): Backdrop {
  return BACKDROPS.filter((b) => within(path, b.path)).sort((a, b) => b.path.length - a.path.length)[0] ?? HOME;
}
