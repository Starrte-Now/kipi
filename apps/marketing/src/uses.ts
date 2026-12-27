import { BUILD } from "./uses/build.ts";
import { LIFE } from "./uses/life.ts";
import { STUDY } from "./uses/study.ts";
import { WORK } from "./uses/work.ts";

/** What people use Kipi for, one page each. Everything here is in docs/user, and the person is the page's own. */
export interface Use {
  readonly slug: string;
  readonly name: string;
  readonly lede: string;
  /** What you ask, what comes back and what it came from. */
  readonly say: string;
  readonly get: string;
  readonly from: string;
  readonly steps: ReadonlyArray<{ readonly do: string; readonly how: string; readonly type?: string }>;
  readonly also: ReadonlyArray<string>;
  readonly know: ReadonlyArray<string>;
}
export interface Role {
  readonly slug: string;
  readonly name: string;
  readonly uses: ReadonlyArray<Use>;
}

const ALL = [...STUDY, ...WORK, ...BUILD, ...LIFE];
const role = (slug: string, name: string, ...slugs: ReadonlyArray<string>): Role => ({
  slug,
  name,
  uses: slugs.map((wanted) => {
    const use = ALL.find((one) => one.slug === wanted);
    if (!use) throw new Error(`${name} lists "${wanted}", which isn't a use case`);
    return use;
  }),
});

/** Who Kipi is for, and what each of them uses it for, the best first. A use case can be under several. */
export const ROLES: ReadonlyArray<Role> = [
  role(
    "students",
    "Students",
    "see-if-you-qualify",
    "compare-programs",
    "statement",
    "recommendation-letters",
    "test-dates",
    "reuse-essays",
    "grades",
    "what-you-learned",
    "track-applications",
    "save-pages",
    "cv-for-one-job",
  ),
  role(
    "researchers",
    "Researchers",
    "papers",
    "research-methods",
    "grant-forms",
    "pick-up-a-study",
    "bios",
    "reading-notes",
    "carry-on",
    "recommendation-letters",
    "save-pages",
  ),
  role(
    "job-seekers",
    "Job seekers",
    "cv-for-one-job",
    "interview-stories",
    "interview",
    "compare-offers",
    "prove-numbers",
    "explain-a-gap",
    "profiles",
    "track-applications",
    "open-source-work",
  ),
  role(
    "professionals",
    "Professionals",
    "performance-review",
    "decisions",
    "people-and-promises",
    "certificates",
    "handover",
    "cv-for-one-job",
    "profiles",
    "company-numbers",
  ),
  role(
    "freelancers",
    "Freelancers",
    "client-briefs",
    "rates",
    "client-notes",
    "contracts",
    "people-and-promises",
    "cv-for-one-job",
    "prove-numbers",
    "carry-on",
  ),
  role(
    "developers",
    "Developers",
    "same-decisions",
    "work-diary",
    "switch-ai",
    "open-source-work",
    "old-side-projects",
    "carry-on",
    "rules",
    "decisions",
  ),
  role(
    "founders",
    "Founders",
    "accelerators",
    "company-numbers",
    "new-teammate",
    "company-dates",
    "company",
    "decisions",
    "grant-forms",
    "people-and-promises",
  ),
  role(
    "teachers",
    "Teachers",
    "classes",
    "lessons-that-worked",
    "cover-a-class",
    "people-and-promises",
    "certificates",
    "what-you-learned",
    "find-documents",
  ),
  role(
    "moving-abroad",
    "Moving abroad",
    "visa-papers",
    "permits",
    "personal-details",
    "offices",
    "forms",
    "expiry-dates",
    "find-documents",
    "save-pages",
  ),
  role(
    "everyone",
    "Everyone",
    "warranties",
    "trips",
    "diary",
    "what-people-like",
    "find-documents",
    "family-details",
    "doctor-notes",
    "expiry-dates",
    "forms",
  ),
];

/** The role that lists a use case highest. A page that lists everything puts it there, once. */
export function homeOf(use: Use): Role | undefined {
  const rank = ({ uses }: Role) => (uses.includes(use) ? uses.indexOf(use) : Infinity);
  return ROLES.toSorted((a, b) => rank(a) - rank(b)).find(({ uses }) => uses.includes(use));
}
export const homeUses = (at: Role) => at.uses.filter((use) => homeOf(use) === at);

/** Every use case once, role by role. */
export const USES = ROLES.flatMap(homeUses);
