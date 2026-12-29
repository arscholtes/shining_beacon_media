// Where a reader can watch the floor live: the chambers' own feeds and C-SPAN's, opened on their own sites.

export type Feed = { name: string; by: string; what: string; url: string };

/** The raw floor feeds, named for whose feed each is. */
export const FEEDS: Feed[] = [
  { name: "House floor", by: "Office of the Clerk", what: "The House’s own feed of the floor, gavel to gavel", url: "https://live.house.gov" },
  { name: "Senate floor", by: "Senate Recording Studio", what: "The Senate’s own floor webcast", url: "https://www.senate.gov" },
  { name: "C-SPAN", by: "C-SPAN", what: "C-SPAN, C-SPAN2 and C-SPAN3: the House, the Senate, hearings and events", url: "https://www.c-span.org" },
];

/** The House Clerk's own YouTube channel, which live.house.gov links to. */
export const HOUSE_CHANNEL = "https://www.youtube.com/USHouseClerk";
/** Its floor sessions as YouTube lists them, newest first: the channel's id with UULV in place of UC. */
export const HOUSE_SESSIONS = "UULVqU8qiVHYmLsF0JIMByCTvw";
