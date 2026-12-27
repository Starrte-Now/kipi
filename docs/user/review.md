# Needs you, Home and review

**Needs you** has everything waiting for your answer on one page, and its number is on every other. **Home** says what your record holds, and lists everything you've kept.

## Needs you

The page is one list, in the order it matters:

1. **Waiting for your answer**: What can't go on without you. Suggestions are grouped by who sent them, each saying what it would add or change, with **Accept** and **Reject** beside it. Press one to see every value in it. **Accept all** takes everything one sender suggests, and **Undo** takes it back. Changes that need your passkey, questions, edits your record turned down, company invites and decisions waiting for you as a company's owner are here too.
2. **Just arrived**: Files nobody has said what they are.
3. **Used by your applications**: Values an open application relies on that nobody has checked. When something looks wrong, this part is **Worth a look** and says what. Press **It's right** when everything on the line is. **Undo** takes it back. Press the name to see the page that proves it. What looks wrong has **Look** instead, because it takes more than a line.
4. **Check the rest when you like**: Everything else nobody has checked, folded away. Nothing waits on it.

The number beside **Needs you** counts only the first part, and **Home** says the same number. With nothing waiting, the page says **Nothing needs you.** and keeps the last two parts under it. Something that arrives while you're on the page goes under what is there, so nothing moves as you press.

## Read your record

**Home** says your record back to you, with every note beside it, newest first. Nothing has to be filed: there are no sections to choose from, and what a note is about is found in its own words.

- **What's next**: The first date still ahead in any of your notes, called what the note calls it, such as "leaves 3 April". For an application it also says how much is still missing.
- **The names**: The people, places and subjects your notes keep coming back to, each with how many notes say it. Press one for a page of its notes, which also says what else comes up with it. Press that too and you have the notes that mention both. **Browse names** has every one, by letter, by the latest or by how many notes. Kipi finds them on your device, without an AI, and the list changes as your notes do. If one isn't a name worth a page, press **Hide it** at the foot of its page. That's kept on this device, and **Browse names** brings it back.
- **The circle**: Kipi's mark. Its large dot turns amber when an agent opened, quoted or changed any of these notes in the last week, and the line beside it says how many and how many of those are new. Press the number to see them. Coming up in a list or a search doesn't count. On a phone, hold the circle and your names open under it: slide down to one and let go to go there, or slide back up to stay. A tap opens the same list to press. The first time you open **Home** on a phone, it shows you how once; touch anything to end that.
- **What waits**: When an agent asks for one small change, **Home** says all of it. Press it to answer on **Needs you**.
- **Ready to copy**: Up to three details on slips of paper, each with **Copy**: what you copied before, then short values from the notes your agents used and the newest ones, then the next date. A slip says **Check** instead while a change to that detail waits for your answer. One you've replaced is never offered.
- **The notes**: The day each was kept is on the left. An amber dot marks one your agents used this week. One that was replaced, looks wrong or disagrees with another says so.
- **Timeline**: At the foot of the notes, **a timeline** lays your record out in years: a bar for each degree or role, a point for each test, paper or award, and a flag for each deadline ahead. A role with no end date shows only as its first day, unless its note says it's current. It's offered once two items have dates. On a phone it shows one year at a time: swipe or use the arrows for another, and press **Name all** to list its papers, awards and tests.
- **Folders**: Beside it, **folders** shows the same notes as your files are kept.

Press a note and it opens on a sheet of its own. Beside it, or under it on a phone, are the names it mentions, the notes most like it, and where it falls in the list you opened it from. `j` and `k` go on through that list, and the way back says where it leads.

Every note says under its name whether it's checked. When it isn't, **It's right** checks it there.

When something looks wrong or two notes disagree, a line on **Home** says so and leads to it.

Kipi runs these checks itself, with no model, and each flag names the stored values it compared:

- A note against its own document (the transcript says 3.71, the note says 3.74), another note, or one of your [profiles](./profiles.md).
- Impossible values: an end date before its start, or a score above the test's maximum.
- Missing proof, duplicates, and one name spelled two ways.
- A note saved as a plain Fact that looks like a role, paper, degree or another type.
- An item that expires within **60 days**, or before an open application needs it ([documents and expiry](./applications.md#documents-and-expiry)).
- A saved [link](./links.md) that an open application relies on and that is gone.
- A value you checked more than a year ago.

Where your record itself says what a value should be, the flag offers that fix.

## Check one item at a time

Press an item's name in **Needs you** to open its card. The cards go on from there: conflicts and items that look wrong first, then items an open application uses, then the rest. Items you already checked, and older versions another note replaced, stay out.

| Key | Action            | Effect                                          |
| --- | ----------------- | ----------------------------------------------- |
| `y` | **It's right**    | Marks what is shown as checked at this version. |
| `e` | **Edit**          | Opens the note to change it.                    |
| `f` | **Apply the fix** | Sets the value the check suggests.              |
| `s` | **Later**         | On to the next one, nothing saved.              |
| `u` | **Undo**          | Puts the last step back.                        |

To fix the large value where it stands, press it, type the right one and press `Enter`. **Undo** puts it back.

On a phone, swipe right for **It's right** and left for **Later**.

When a value has a page behind it, such as a PDF of your transcript, the page opens beside the value and the value is highlighted. Kipi highlights only a value the page prints once, so check the line yourself when there's no highlight. A vault document never opens by itself.

Kipi asks for your passkey the first time you say something is right. That one check covers the next **50** items for **10 minutes**, and it asks again when either runs out. Checking needs a connection.

From your Claude, ask it to review your record with you. It shows the same items and gives you an approval link instead of a passkey prompt.

## What "It's right" checks

**It's right** marks the values the item shows, at the note's current version. A later change to one of them needs your approval.

- **Prose notes**: A note with no value fields shows its body, and **It's right** checks the body. From then on, a change to the body needs your approval too.
- **Fields and body**: A note with a checked body that later gains a value field shows both, and **It's right** checks both.
- **Empty notes**: A note with no value fields and no body can't be marked right. Kipi doesn't check titles.
- **What a connector saw**: The part of a note that GitHub, a DOI lookup or a profile check filled in isn't part of it. You can't vouch for another site.
- **Profiles that couldn't be read**: A profile Kipi couldn't read keeps that flag after you mark it correct. You checked what your record says, not what the site shows.

## Competing decisions

Review compares the decisions written in your project notes. A `Decision:` line, or the `## Progress` section, that differs between two projects with the same title asks for your review. Review doesn't decide which statement is true. Projects linked to different GitHub repos are never compared.

- **Open** the other note to compare the two.
- **Edit** to correct the one in front of you.
- **Later** to come back to it.
- **Keep this one and mark the other superseded** keeps the other note as history. **Undo** takes that decision back.

A matching open question shows **Answer existing question**, and a pending change to either note links to **Needs you**. A settings or preference note dated over a year ago that nobody checked is flagged with "Is it still current?".

## Tidy your record

Over months, agents save notes in the wrong place. A paper saved as a plain Fact is missing when you ask for all your papers.

1. Kipi flags these notes as it goes. When five or more are misfiled or saved twice, the weekly email says how many.
2. Ask your Claude to **"Tidy my record"**. It reads each flagged note and shows you one plan.
3. Approve the plan with your passkey. Nothing moves before that.
4. Kipi then asks itself questions about the moved notes, before and after, and your Claude tells you if any got harder to find. One **undo** puts everything back.

If a flagged note really is a plain Fact, press **It's right** on it and the flag goes away.

## Laptop and offline

Kipi runs the same checks everywhere, so the site, your Claude and your laptop copy flag the same items. On a laptop, your Claude reads the checks from the [local copy](./local-copy.md), offline too. Offline, it sees only what that copy holds, and proposals wait until you reconnect.
