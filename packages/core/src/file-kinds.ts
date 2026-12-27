import type { LockedKind } from "./lock.ts";

/** What a file can be, as the record keeps it. A person can also type a word of their own. */
export type FileKind =
  | "passport"
  | "national-id"
  | "visa"
  | "photo"
  | "transcript"
  | "test-report"
  | "certificate"
  | "letter"
  | "cv"
  | "bank-statement";

const HINTS: ReadonlyArray<readonly [FileKind, RegExp]> = [
  ["passport", /passport|passeport|reisepass|\bpass\b|パスポート|جواز/iu],
  [
    "national-id",
    /driv(?:ing|er)[^a-z]*s?[-_ ]*licen[cs]e|\bid[-_ ]?(?:card|kort)|identity|residence|permit|\bnid\b/iu,
  ],
  ["visa", /visa/iu],
  ["photo", /photo|foto|passbild|headshot|portrait|写真|\d{2}\s?x\s?\d{2}/iu],
  ["transcript", /transcript|marksheet|grades/iu],
  ["test-report", /ielts|toefl|\bgre\b|\bsat\b|score|\btrf\b/iu],
  ["cv", /\bcv\b|(?:^|[ _])cv[ _.]|resume|résumé/iu],
  ["letter", /letter|reference|recommendation/iu],
  ["certificate", /certificate|diploma|degree|licen[cs]e|examensbevis/iu],
  ["bank-statement", /bank|statement(?![-_ ]*of[-_ ]*purpose)/iu],
];

/** What a file's name says it is. The first hint wins, so a name that could be an ID is taken for one. */
export const likelyKind = (name: string): FileKind | undefined =>
  HINTS.find(([, pattern]) => pattern.test(name))?.[0];

const ID_WORD = /(?<!\p{L})(?:n?ids?|identification)(?!\p{L})/iu;

/**
 * Which of the two the lock takes a file's name suggests, if either. It takes more names than `likelyKind`, whose
 * answer files a document away: here a wrong guess costs one press, and a missed one sends a passport unlocked.
 */
export function namesIdentity(name: string): LockedKind | undefined {
  const plain = name.normalize("NFKC");
  const likely = likelyKind(plain);
  if (likely === "passport" || likely === "national-id") return likely;
  const words = plain
    .replace(/\.\w{1,5}$/, "")
    // "MyNationalID" and "IDFront" are words written together.
    .replaceAll(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .replaceAll(/(\p{Lu})(\p{Lu}\p{Ll}{2})/gu, "$1 $2");
  return ID_WORD.test(words) ? "national-id" : undefined;
}

const VAULT_KIND =
  /(?:^|-)(?:passports?|visas?|n?ids?|identity|identities|identification|permits?|residen(?:ce|cy|t)|driv(?:ing|er|ers)-licen[cs]es?|bank|(?:account|card|financial)-statements?)(?:-|$)/;
/** Whether a kind, in whatever words, is one only the person may open. */
export const isVaultKind = (kind: string): boolean => VAULT_KIND.test(kind);

const PRIVATE: ReadonlySet<FileKind> = new Set([
  "passport",
  "national-id",
  "visa",
  "photo",
  "bank-statement",
]);

/**
 * Whether anything in a file's name suggests a photo or something only the person may open. Every hint counts here, not
 * the likeliest alone: "Statement March, reference 1234" reads as a letter first and is a bank statement all the same.
 */
export const namesPrivate = (name: string): boolean =>
  HINTS.some(([kind, pattern]) => PRIVATE.has(kind) && pattern.test(name)) ||
  isVaultKind(
    name
      .replace(/\.\w{1,5}$/, "")
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}]+/gu, "-"),
  );

/**
 * Whether a saved value's own name says it's an ID number: the passport reader gives `passport.`, and the person gives
 * the rest. A note's `number` can't say so, since an agent writes notes and could point it at a password.
 */
export const namesIdNumber = (name: string): boolean =>
  /^(?:passport|national-id|nid|id|visa|license)\.|(?:^|[._-])passport(?:-?(?:no|num|number))?$/.test(name);
