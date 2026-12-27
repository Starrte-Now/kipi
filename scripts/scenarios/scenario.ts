import type { Page } from "playwright";

import type { Agent } from "./agent.ts";

export interface Scenario {
  readonly empty?: boolean;
  readonly next?: string;
  readonly agent?: Grants;
  /** For one that reads the clipboard: a browser has one for all its pages, and other scenarios copy meanwhile. */
  readonly ownBrowser?: boolean;
  readonly steps: ReadonlyArray<Step>;
}

export interface Grants {
  readonly level?: "read" | "propose" | "write";
  readonly sensitive?: boolean;
  readonly hold?: string;
  readonly companies?: boolean;
  /** Starts as a real new AI does, with nothing chosen for it. Without it a scripted one sees every normal note. */
  readonly notes?: "none";
}

export interface Step {
  readonly name: string;
  readonly run: (page: Page, account: Account) => Promise<void>;
}

export interface Another {
  readonly page: Page;
  readonly signIn: (next: string) => Promise<void>;
  readonly agent: (grants: Grants) => Agent;
}

export interface Account {
  readonly tag: string;
  readonly agent: Agent;
  readonly freshAgent: () => Agent;
  /** A page in a browser of its own, where nobody is signed in. `signIn` makes it a second person. */
  readonly another: () => Promise<Another>;
}
