/**
 * Username filter for Stacked Sparring.
 * Kept in its own module so the Worker can import it without a package install.
 * Rejected names are not logged here.
 */

const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

const LOOKALIKE = {
  а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t",
  у: "y", х: "x", і: "i", ї: "i", є: "e", ј: "j", ѕ: "s", ԁ: "d", ԍ: "g",
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p",
  τ: "t", υ: "y", χ: "x",
  "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ɢ": "g", "ʜ": "h", "ɪ": "i",
  "ᴊ": "j", "ᴋ": "k", "ʟ": "l", "ᴍ": "m", "ɴ": "n", "ᴏ": "o", "ᴘ": "p", "ʀ": "r",
  "ᴛ": "t", "ᴜ": "u", "ᴠ": "v", "ᴡ": "w", "ʏ": "y", "ᴢ": "z",
};

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };

const ALLOW = new Set([
  "scunthorpe", "cassandra", "dickson", "hancock", "essex", "nigeria", "analyst",
  "assassin", "classic", "shitake", "shiitake", "vandyke",
  "retashredda", "tessapressa", "enclo", "klowie", "selank", "semax", "nadmax",
  "thetanman", "wolverine", "deadpool", "cjc1295", "captainstacked", "ipamorelin",
  "ghkcu", "reta", "tessa", "stackedsquad", "bigstacks",
]);

// Distinctive terms can appear inside a compacted dodge such as FuckFace.
// Short or ambiguous terms match whole words only, so Grape, Peacock, and Spice stay allowed.
const SUBSTRING_BLOCK = [
  "fuck", "fvck", "phuck", "fcuk", "motherfucker", "asshole", "dickhead",
  "nigger", "nigga", "faggot", "retard", "tranny",
  "hitler", "heilhitler", "whitepower", "siegheil", "swastika",
  "pedophile", "suicide", "killmyself", "killyourself",
  "stackedbiologics", "officialstacked", "mrstacked",
];

const WORD_BLOCK = [
  "fuck", "fvck", "phuck", "fuk", "fcuk", "fuq", "shit", "shyt", "bitch", "biatch",
  "ass", "dick", "cock", "cunt", "pussy", "slut", "whore", "penis", "vagina",
  "sex", "porn", "cum", "jizz", "tit", "tits", "fag", "nig", "hoe",
  "nazi", "kkk", "rape", "rapist", "pedo", "kys", "spic", "dyke", "paki",
  "kike", "chink", "gook", "beaner",
  "admin", "moderator", "mod", "official",
];

const PHRASE_BLOCK = [
  "kill yourself", "kill myself", "kill all", "gas the",
  "white power", "heil hitler", "sieg heil",
  "stacked biologics", "official stacked", "stacked biologics official",
  "mr stacked",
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
  const folded = mapChars(stripped.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase());
  const leeted = leet(folded);
  const words = leeted.split(/[^a-z0-9]+/).filter(Boolean);
  const compact = words.join("");
  return {
    raw: stripped,
    words,
    compact,
    collapsedWords: words.map(collapseRepeats),
    phrase: words.join(" "),
    digits: stripped.replace(/\D+/g, ""),
  };
}

function allowedWord(word) {
  return ALLOW.has(word) || ALLOW.has(collapseRepeats(word));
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

function wordMatches(word, term) {
  if (allowedWord(word)) return false;
  if (word === term) return true;
  const collapsedWord = collapseRepeats(word);
  const collapsedTerm = collapseRepeats(term);
  // Collapse only catches doubled-letter dodges of the same word, not Rapper -> rape or Spice -> spic.
  return collapsedTerm.length >= 3 && word.length > term.length && collapsedWord === collapsedTerm;
}

export function usernameBlocked(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return false;
  const norm = normalize(raw);
  if (!norm.compact && !norm.digits) return false;
  if (ALLOW.has(norm.compact)) return false;
  if (norm.phrase === "van dyke") return false;

  if (norm.digits.includes("1488")) return true;

  for (const phrase of PHRASE_BLOCK) {
    if (norm.phrase === phrase || norm.phrase.includes(phrase)) return true;
  }
  if (norm.compact === "mrstacked" || norm.compact.startsWith("mrstacked")) return true;

  for (const term of SUBSTRING_BLOCK) {
    if (norm.compact.includes(term) && !coveredByAllowlist(norm.compact, term, norm.words)) return true;
  }
  for (const term of WORD_BLOCK) {
    if (norm.words.some((word) => wordMatches(word, term))) return true;
    if (norm.compact === term) return true;
    const collapsedTerm = collapseRepeats(term);
    if (collapsedTerm.length >= 3 && norm.compact.length > term.length && collapseRepeats(norm.compact) === collapsedTerm) return true;
  }
  return false;
}

export function publicUsername(value) {
  const name = String(value ?? "").trim();
  if (!name || usernameBlocked(name)) return "Player";
  return name;
}

export const USERNAME_BLOCKED_ERROR = "That username isn't allowed. Pick a different one.";
