/**
 * What the app tells a player about their POESESSID, in one place so no page promises more than
 * another. The cookie is a full login session; the limits below are the app's, not the cookie's.
 * The owner's cookie also runs the poller's shared jobs (scheduler/poller.ts: snipe scan and its
 * re-checks, boss item prices), so "only for your own searches" would be false on that account.
 */
export const POESESSID_IS = "POESESSID is your pathofexile.com login: whoever has it is logged in as you, so treat it like a password.";

export const POESESSID_USE =
  "The app only searches the trade site with it and reads only the stash tabs you made public; it never lists, buys or whispers. " +
  "On the app owner's account it also runs the snipe scan and the boss item prices everyone here sees.";

export const POESESSID_STORED = "It is stored encrypted and never shown again.";
