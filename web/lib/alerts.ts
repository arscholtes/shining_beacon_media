// The alerts onboarding offers. Each id is a row of editorial.event_type; the wording is the Onboarding design's.
export const ALERT_KINDS = [
  { id: "rep_voted", label: "One of my representatives votes", detail: "With how they voted, and what they said before" },
  { id: "vote_scheduled", label: "A floor vote is scheduled on a bill I follow", detail: "With a preview of what it takes to pass" },
  { id: "executive_action", label: "A new executive order is signed", detail: null },
  { id: "case_decided", label: "The Supreme Court decides a case I follow", detail: null },
  { id: "local_agenda", label: "My city or county posts a meeting agenda", detail: null },
  { id: "show_live", label: "A show I follow goes live", detail: null },
] as const;
