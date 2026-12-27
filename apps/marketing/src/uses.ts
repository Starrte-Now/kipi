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
export const PARTS: ReadonlyArray<{ readonly part: string; readonly uses: ReadonlyArray<Use> }> = [
  {
    part: "Getting hired",
    uses: [
      {
        slug: "cv-for-one-job",
        name: "Write a CV for one job",
        lede: "Your AI writes it from your record, and Kipi checks every number, date and name before you download it.",
        say: "Update my CV for this job.",
        get: "One page, built for that job. Every date and number is checked against your record.",
        from: "Your roles, your projects and the job post",
        steps: [
          {
            do: "Bring in what you have",
            how: "Upload an old CV on the site, or import a LinkedIn export from your laptop.",
          },
          {
            do: "Give your AI the job post",
            how: "Paste the link or the text, and ask.",
            type: "Write a one-page CV for this job from my Kipi record.",
          },
          {
            do: "Fix what doesn't match",
            how: "Every claim keeps the note it came from. A CV with a wrong one won't download until it's fixed.",
          },
          { do: "Download the PDF", how: "Your AI gives you a link. Open it on the site, signed in." },
        ],
        also: [
          "Write the cover letter too.",
          "Which of my projects fits this job best?",
          "Check my CV against my record again.",
        ],
        know: [
          "Only you can download the PDF.",
          "Once you've applied, that version is frozen. Your AI writes a new one instead.",
        ],
      },
      {
        slug: "interview",
        name: "Get ready for an interview",
        lede: "A new chat already knows your work and the job, so you practise instead of explaining.",
        say: "What will they ask me at Fernway?",
        get: "They build delivery robots, so expect questions on your robot dashboard.",
        from: "Your CV and the job post",
        steps: [
          {
            do: "Save the job",
            how: "Give your AI the job post and ask it to start an application in Kipi.",
          },
          {
            do: "Practise",
            how: "Do it on the train, on your phone. It's the same memory.",
            type: "Ask me what Fernway will ask, one question at a time.",
          },
          {
            do: "Say how it went",
            how: "Tell it right after, while it's fresh. The next chat knows, on any machine.",
          },
        ],
        also: [
          "Which story should I tell about a hard deadline?",
          "What should I ask them?",
          "They want a test task by Monday.",
        ],
        know: ["The questions come from your AI. Kipi gives it your facts."],
      },
      {
        slug: "track-applications",
        name: "Track every application",
        lede: "Jobs, universities and scholarships, each with its deadline, where it stands and what's missing.",
        say: "Where do my applications stand?",
        get: "Fernway wants a test task by Monday. Two more are waiting for an answer.",
        from: "Your applications",
        steps: [
          {
            do: "Add one",
            how: "Give your AI the page.",
            type: "Track this application in Kipi, with everything it asks for.",
          },
          {
            do: "See what's missing",
            how: "Kipi checks what it can against your record. You tick the rest.",
          },
          {
            do: "Say when something changes",
            how: "Preparing, submitted, interview, decision. Tell your AI, or change it on the site.",
          },
        ],
        also: [
          "What's due in the next two weeks?",
          "What's still missing for Eastmere?",
          "I submitted Halvorsen today.",
        ],
        know: ["Anything that runs out before a deadline is flagged on that application."],
      },
      {
        slug: "work-diary",
        name: "Remember what you built",
        lede: "The work diary reads your git history on your laptop and keeps a log of what you did each month.",
        say: "What did I ship this year?",
        get: "Month by month, from your own commits. No code ever leaves your laptop.",
        from: "Your work diary",
        steps: [
          {
            do: "Look first",
            how: "This prints what it would log. Nothing leaves the laptop.",
            type: "kipi diary show ~/Work",
          },
          {
            do: "Turn it on",
            how: "It covers every repo in that folder. Then accept Work diary in Needs you, on the site.",
            type: "kipi diary on ~/Work",
          },
          {
            do: "Use it",
            how: "Work you'd have forgotten is there when you need it.",
            type: "Write the projects section of my CV for this job.",
          },
        ],
        also: ["What did I work on in March?", "Which project used Rust?"],
        know: [
          "It's off until you turn it on.",
          "It logs only your own commits, never a teammate's.",
          "Passwords, keys and emails are taken out before anything is sent.",
        ],
      },
      {
        slug: "profiles",
        name: "Keep your profiles right",
        lede: "Kipi compares your profiles with your record and gives you the text to paste where they differ.",
        say: "Is my LinkedIn up to date?",
        get: "Your headline is old. Here's the new one, ready to paste.",
        from: "Your record and your profile",
        steps: [
          { do: "Add the profile", how: "Ask your AI to add it, with its link." },
          {
            do: "Show it's yours",
            how: "For LinkedIn, X and ORCID, paste a short code into your bio, then press Check now. You can remove it after.",
          },
          {
            do: "Paste the fix",
            how: "Each difference shows what the site says and what your record says, with a Copy button.",
          },
        ],
        also: ["Add my GitHub profile to Kipi.", "Which of my profiles still say student?"],
        know: [
          "It works with LinkedIn, X, GitHub, ORCID, Google Scholar and any public page.",
          "Some sites can't be read, like ResearchGate. Kipi reminds you to check those yourself.",
        ],
      },
    ],
  },
  {
    part: "Getting in",
    uses: [
      {
        slug: "see-if-you-qualify",
        name: "See if you qualify",
        lede: "Kipi checks each requirement against your real scores and documents, on the day of the deadline.",
        say: "Can I apply to Eastmere?",
        get: "Yes. Your IELTS is enough, and still valid on the deadline. One letter is missing.",
        from: "Its requirements and your scores",
        steps: [
          {
            do: "Give it the program's page",
            how: "Your AI writes down what they ask for.",
            type: "Add Eastmere to my applications, with its requirements.",
          },
          {
            do: "Read the checklist",
            how: "A requirement is met only when your record proves it. An expired test doesn't count.",
          },
          { do: "Close the gaps", how: "Ask what's left, and do the soonest first." },
        ],
        also: ["Which of my three has the lowest IELTS bar?", "Will my IELTS still be valid in January?"],
        know: ["Grades and scores are private. An AI sees them only after you allow it with your passkey."],
      },
      {
        slug: "recommendation-letters",
        name: "Chase recommendation letters",
        lede: "Who you asked, who sent it and which application is still waiting.",
        say: "Who still owes me a letter?",
        get: "Prof. Okafor. You asked on 2 December, and Eastmere needs it by 15 January.",
        from: "Your letters",
        steps: [
          {
            do: "Write down who you'll ask",
            how: "One line is enough.",
            type: "Prof. Okafor is writing my letter for Eastmere.",
          },
          {
            do: "Keep it current",
            how: "To ask, requested, sent, received. Kipi asks you about the ones still owed.",
          },
          { do: "Get it over the line", how: "It counts only when the portal shows it arrived." },
        ],
        also: ["Draft a polite reminder to Prof. Okafor.", "Which applications are waiting on a letter?"],
        know: ["Kipi never stores or sends the letter itself. That goes through the university."],
      },
      {
        slug: "statement",
        name: "Draft your statement",
        lede: "Your AI starts from what you've really done, and writes it the way you like.",
        say: "Draft my statement for Halvorsen.",
        get: "Two pages from your real work, in the tone you set.",
        from: "Your projects and your rules",
        steps: [
          {
            do: "Set your tone once",
            how: "Say how you write and what never to claim. Every AI follows it.",
            type: "Remember: short sentences, no jargon, never oversell me.",
          },
          {
            do: "Ask for the draft",
            how: "Name the program. Your AI reads its notes and yours.",
            type: "Draft my statement for Halvorsen, two pages.",
          },
          { do: "Check it", how: "Every number, date and name points to the note it came from." },
        ],
        also: ["Make the opening about the Swahili paper.", "Shorten it to 500 words."],
        know: ["If a draft quotes a grade, Kipi treats the draft as private too."],
      },
      {
        slug: "papers",
        name: "Keep your papers current",
        lede: "Give Kipi a DOI. It fills in the rest and looks again every week.",
        say: "Add my new paper.",
        get: "Give it the DOI. The title, authors and citations fill themselves in.",
        from: "Public registries",
        steps: [
          { do: "Add the DOI", how: "Any form of it works, even the doi.org link." },
          {
            do: "Or link your ORCID",
            how: "Your public works arrive in Needs you, one for each paper, for you to accept.",
          },
          { do: "Say which author you are", how: "Kipi never guesses from a name. It asks." },
        ],
        also: ["How many citations do my papers have?", "List my papers for this form."],
        know: ["A paper you turn down is never suggested again."],
      },
    ],
  },
  {
    part: "Paperwork",
    uses: [
      {
        slug: "forms",
        name: "Fill in long forms",
        lede: "Scholarships, visas, admissions. Your AI answers what your record knows and lists what only you can say.",
        say: "Fill in this form from Kipi.",
        get: "31 answers, each with where it came from. Four only you can give. You press Submit.",
        from: "Your whole record",
        steps: [
          {
            do: "Paste the form",
            how: "Or have your AI open the page.",
            type: "Fill in this form from my Kipi record.",
          },
          {
            do: "Check each part",
            how: "On a big form it goes a section at a time. You see each answer before it's typed.",
          },
          { do: "Let it type", how: "It uses a browser agent you already have, such as Claude in Chrome." },
          { do: "Press Submit yourself", how: "Signing in, passwords, ID numbers and Submit stay with you." },
        ],
        also: ["What does this form ask that I don't have?", "Go on with the visa form from last week."],
        know: ["Read the page before you submit. A browser agent can type something you didn't see."],
      },
      {
        slug: "expiry-dates",
        name: "Never miss an expiry date",
        lede: "Passports, tests and certificates. Kipi emails you before they run out.",
        say: "What runs out soon?",
        get: "Your passport, on 14 August. You get an email 60, 30 and 7 days before.",
        from: "Your documents",
        steps: [
          { do: "Add the document", how: "Upload it on the site and say what it is." },
          { do: "Check the date", how: "Press It's right, so Kipi knows you've seen it." },
          { do: "Forget about it", how: "The emails come 60, 30 and 7 days before, and on the day." },
        ],
        also: ["Does anything run out before my Eastmere deadline?", "When does my IELTS expire?"],
        know: ["The email never names a private document, such as your passport. It only counts it."],
      },
      {
        slug: "find-documents",
        name: "Find any document",
        lede: "Ask for the thing you need, not the file it's in.",
        say: "When does my laptop warranty end?",
        get: "14 March 2028.",
        from: "Northvale Tech receipt",
        steps: [
          { do: "Drop files in", how: "PDFs, photos and scans, on the site." },
          { do: "Say what each one is", how: "No AI sees what's in a file until you do." },
          { do: "Ask, or type", how: "Ask your AI in your own words, or search on the site." },
        ],
        also: ["Find my transcript.", "How much was the laptop?"],
        know: [
          "Your ID numbers and passwords go in a vault. No page shows them, and no AI reads them unless you allow it.",
        ],
      },
      {
        slug: "save-pages",
        name: "Keep a page before it changes",
        lede: "Save the rules you're relying on, exactly as they were.",
        say: "Save this scholarship page.",
        get: "Saved as a PDF, as it is today. If the page disappears, you'll know.",
        from: "Your saved links",
        steps: [
          {
            do: "Paste the link",
            how: "Say what it's for.",
            type: "Save this page for my Eastmere application.",
          },
          { do: "Kipi keeps a copy", how: "A PDF of the page on the day you saved it, with your files." },
          {
            do: "It keeps looking",
            how: "Every week it checks the page is still there, and flags it if an open application needs it.",
          },
        ],
        also: ["What did the scholarship page say about budgets?", "Which pages have I saved for Eastmere?"],
        know: ["Pages over 10 MB aren't copied, but Kipi still checks they're there."],
      },
      {
        slug: "company",
        name: "Answer for your company",
        lede: "One record your team shares, for grant, vendor and startup forms.",
        say: "Fill in this grant form for Acme.",
        get: "Done, from the record your team shares. Your own stays yours.",
        from: "Acme's record",
        steps: [
          { do: "Start the company", how: "Press your initial in the corner, then Start a company." },
          { do: "Invite people", how: "Owners, editors and viewers. Only owners see funding." },
          {
            do: "Let your AI in",
            how: "Allow it in Account, with your passkey. Then ask.",
            type: "Fill in this form for Acme Robotics from Kipi.",
          },
        ],
        also: ["Which email should we give for grants?", "Add the Acme project to my own record."],
        know: ["The company never sees your own record.", "If you leave, you keep what you added to yours."],
      },
    ],
  },
  {
    part: "Every day",
    uses: [
      {
        slug: "carry-on",
        name: "Carry on where you stopped",
        lede: "Start on one laptop with one AI. Go on from another, with a different one.",
        say: "Pick up where we left off.",
        get: "The launch is 12 May and the price is agreed. The press invite is next.",
        from: "Your launch plan",
        steps: [
          {
            do: "Connect your AIs",
            how: "Claude, Codex, or any other that speaks MCP. Do it once for each.",
          },
          {
            do: "Say what to keep",
            how: "At the end of a chat, one line is enough.",
            type: "Save where we are to Kipi.",
          },
          { do: "Go on anywhere", how: "Open a new chat on any machine and ask." },
        ],
        also: ["What did I decide about the price?", "What's next on the launch?"],
        know: ["A new AI sees no notes until you choose some for it."],
      },
      {
        slug: "decisions",
        name: "Remember why you decided",
        lede: "Keep the reason with the decision, so you don't argue it twice.",
        say: "Why did we rule out the agency?",
        get: "Over budget. You said to look again after the launch.",
        from: "Your decision, 3 March",
        steps: [
          {
            do: "Say it when you decide",
            how: "Give the reason too.",
            type: "We're not using an agency. All three quotes are over budget.",
          },
          { do: "Say when to look again", how: "A date, or after something happens." },
          { do: "Ask later", how: "Any AI you've connected gives the same answer." },
        ],
        also: ["What did we decide in March?", "What should I look at again after the launch?"],
        know: ["If two notes about a project disagree, Kipi shows you both."],
      },
      {
        slug: "diary",
        name: "Keep a diary that helps",
        lede: "Write how your day went. What matters finds its way to the right note.",
        say: "She said yes! It's due 15 January.",
        get: "Your words stay as you wrote them. The date goes where it belongs.",
        from: "Your diary",
        steps: [
          { do: "Write a line", how: "Open Diary on the site, type and press Enter." },
          { do: "Give it to your AI", how: "Every few days or weeks, press Give them to Claude." },
          { do: "See what it took", how: "It's marked in your own words, with a link to where it went." },
        ],
        also: ["When did I last talk to Prof. Okafor?", "What was I worried about in June?"],
        know: [
          "The diary is private. Only an AI you allow can read it.",
          "Nothing you wrote is ever changed.",
        ],
      },
      {
        slug: "rules",
        name: "Set your rules once",
        lede: "Your tone, your words and what never to say about you, for every AI you use.",
        say: "Short answers. Never say I'm certified.",
        get: "Every AI you connect reads them. Kipi turns away a note that breaks one.",
        from: "Your settings",
        steps: [
          {
            do: "Say how you like things",
            how: "Your AI saves it to your settings.",
            type: "Remember: short answers, and ask before you spend.",
          },
          {
            do: "Say what's never true",
            how: "Kipi refuses any AI's note that says it, and tells the AI why.",
          },
          {
            do: "Teach it your words",
            how: "Search then finds both.",
            type: "When I say NTU, I mean Northvale Technical University.",
          },
        ],
        also: ["What rules have I set?", "Use British spelling from now on."],
        know: ["An AI can add a rule. Taking one away always waits for you."],
      },
    ],
  },
];
export const USES = PARTS.flatMap(({ part, uses }) => uses.map((use) => ({ ...use, part })));
