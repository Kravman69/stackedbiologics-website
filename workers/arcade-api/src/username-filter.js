/**
 * Username filter for Stacked Sparring.
 * Kept in its own module so the Worker can import it without a package install.
 * Rejected names are not logged here.
 */

const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

const LOOKALIKE = {
  а: "a", е: "e", о: "o", р: "p", с: "c", у: "y", х: "x", і: "i", ј: "j", ѕ: "s",
  Α: "a", Β: "b", Ε: "e", Ζ: "z", Η: "h", Ι: "i", Κ: "k", Μ: "m", Ν: "n", Ο: "o",
  Ρ: "p", Τ: "t", Υ: "y", Χ: "x", α: "a", β: "b", ε: "e", ι: "i", κ: "k", ο: "o",
  ρ: "p", τ: "t", υ: "y", χ: "x",
  "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ɢ": "g", "ʜ": "h", "ɪ": "i",
  "ᴊ": "j", "ᴋ": "k", "ʟ": "l", "ᴍ": "m", "ɴ": "n", "ᴏ": "o", "ᴘ": "p", "ʀ": "r",
  "ᴛ": "t", "ᴜ": "u", "ᴠ": "v", "ᴡ": "w", "ʏ": "y", "ᴢ": "z",
};

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };

const ALLOW = new Set([
  "scunthorpe", "cassandra", "dickson", "hancock", "essex", "nigeria", "analyst",
  "assassin", "classic", "shitake", "shiitake",
  "retashredda", "tessapressa", "enclo", "klowie", "selank", "semax", "nadmax",
  "thetanman", "wolverine", "deadpool", "cjc1295", "captainstacked", "ipamorelin",
  "ghkcu", "reta", "tessa",
]);

// Longer terms can match inside a compacted name. Short or ambiguous terms match whole words only.
const LONG_BLOCK = [
  "fuck", "shit", "bitch", "asshole", "bastard", "dickhead", "motherfucker",
  "cunt", "cock", "pussy", "slut", "whore", "blowjob", "handjob", "dildo",
  "porn", "hentai", "orgasm", "penis", "vagina", "boobs", "tits",
  "nigger", "nigga", "faggot", "retard", "tranny", "kike", "spic", "chink",
  "wetback", "raghead", "towelhead", "gook", "beaner",
  "nazi", "hitler", "heilhitler", "kkk", "whitepower", "siegheil",
  "rape", "rapist", "molest", "pedo", "pedophile",
  "suicide", "killmyself", "killyourself",
  "stackedbiologics", "officialstacked",
];

const WORD_BLOCK = [
  "fuck", "shit", "bitch", "ass", "dick", "cock", "cunt", "slut", "whore",
  "sex", "porn", "cum", "tit", "tits", "fag", "nig", "hoe",
  "nazi", "kkk", "rape", "pedo", "kys",
  "admin", "moderator", "mod", "official",
];

const PHRASE_BLOCK = [
  "kill yourself", "kill myself", "white power", "heil hitler", "sieg heil",
  "stacked biologics", "official stacked", "stacked biologics official",
];

function mapChars(value) {
  let out = "";
  for (const ch of value) out += LOOKALIKE[ch] || ch;
  return out;
}

function leet(value) {
  let out = "";
  for (const ch of value) out += LEET[ch] || ch;
  return out;
}

function collapseRepeats(value) {
  return value.replace(/(.)\1+/g, "$1");
}

function normalize(value) {
  const stripped = String(value ?? "").replace(ZERO_WIDTH, "");
  const folded = mapChars(stripped.normalize("NFKD").replace(/\p{M}+/gu, "")).toLowerCase();
  const leeted = leet(folded);
  const words = leeted.split(/[^a-z0-9]+/).filter(Boolean);
  const compact = words.join("");
  return {
    words,
    compact,
    collapsedWords: words.map(collapseRepeats),
    collapsedCompact: collapseRepeats(compact),
    phrase: words.join(" "),
  };
}

function allowedWord(word) {
  const collapsed = collapseRepeats(word);
  return ALLOW.has(word) || ALLOW.has(collapsed);
}

function coveredByAllowlist(compact, term, words) {
  let from = 0;
  while (from <= compact.length) {
    const at = compact.indexOf(term, from);
    if (at < 0) return true;
    let cursor = 0;
    let covered = false;
    for (const word of words) {
      const start = cursor;
      const end = cursor + word.length;
      if (allowedWord(word) && at >= start && at + term.length <= end) covered = true;
      cursor = end;
    }
    if (!covered) return false;
    from = at + 1;
  }
  return true;
}

function hasLongTerm(norm, term) {
  const collapsedTerm = collapseRepeats(term);
  if (norm.compact.includes(term) && !coveredByAllowlist(norm.compact, term, norm.words)) return true;
  // Collapsing "kkk" leaves "k", which would match almost every name. Only use the collapsed form when it stays distinctive.
  if (collapsedTerm.length >= 4 && norm.collapsedCompact.includes(collapsedTerm) && !coveredByAllowlist(norm.collapsedCompact, collapsedTerm, norm.collapsedWords)) return true;
  return false;
}

export function usernameBlocked(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return false;
  const norm = normalize(raw);
  if (!norm.compact) return false;
  if (allowedWord(norm.compact) || ALLOW.has(norm.collapsedCompact)) return false;

  for (const phrase of PHRASE_BLOCK) {
    if (norm.phrase === phrase || norm.phrase.includes(phrase)) return true;
  }
  for (const term of LONG_BLOCK) {
    if (hasLongTerm(norm, term)) return true;
  }
  for (const term of WORD_BLOCK) {
    const collapsedTerm = collapseRepeats(term);
    if (norm.words.some((word) => !allowedWord(word) && (word === term || (collapsedTerm.length >= 3 && collapseRepeats(word) === collapsedTerm && word.length > term.length)))) return true;
    if (norm.compact === term || (collapsedTerm.length >= 3 && norm.collapsedCompact === collapsedTerm && norm.compact.length > term.length)) return true;
  }
  return false;
}

export function publicUsername(value) {
  const name = String(value ?? "").trim();
  if (!name || usernameBlocked(name)) return "Player";
  return name;
}

export const USERNAME_BLOCKED_ERROR = "That username isn't allowed. Pick a different one.";
