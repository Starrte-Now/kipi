import { expect, it } from "vite-plus/test";

import { isVaultKind, likelyKind, namesIdentity, namesPrivate } from "./file-kinds.ts";

it.each([
  "passport",
  "old-passport",
  "national-id",
  "id-card",
  "identity-card",
  "student-id",
  "nid",
  "visa",
  "residence-permit",
  "driving-licence",
  "drivers-license",
  "bank-statement",
  "bank-statements",
  "my-bank-statement",
  "credit-card-statement",
  "passports",
  "old-visas",
  "uk-residence-permit",
  "work-permit",
  "full-driving-licence",
])("keeps %s in the vault", (kind) => expect(isVaultKind(kind)).toBe(true));

it.each([
  "transcript",
  "test-report",
  "photo",
  "cv",
  "letter",
  "birth-certificate",
  "statement-of-purpose",
  "video-idea",
  "video",
  "nursing-licence",
])("leaves %s to the checks", (kind) => expect(isVaultKind(kind)).toBe(false));

it.each([
  "Driving Licence (front).pdf",
  "drivers-license.pdf",
  "Nadia_NID.pdf",
  "Bank letter.pdf",
  "Statement March reference 1234.pdf",
  "Certificate photo.pdf",
])("takes the name %s for a private file", (name) => expect(namesPrivate(name)).toBe(true));

it.each(["Nursing licence.pdf", "IELTS score.pdf", "Statement of Purpose, TUM.pdf"])(
  "leaves the name %s to the checks",
  (name) => expect(namesPrivate(name)).toBe(false),
);

it("reads a driving licence as an ID and a statement of purpose as no bank statement", () => {
  expect(likelyKind("driving licence.pdf")).toBe("national-id");
  expect(likelyKind("Driver's License.pdf")).toBe("national-id");
  expect(likelyKind("nursing-licence.pdf")).toBe("certificate");
  expect(likelyKind("statement-of-purpose.pdf")).toBeUndefined();
  expect(likelyKind("statement march.pdf")).toBe("bank-statement");
});

it.each([
  ["Passport scan.pdf", "passport"],
  ["boarding_pass_passport.pdf", "passport"],
  ["パスポート.jpg".normalize("NFD"), "passport"],
  ["national-id.pdf", "national-id"],
  ["ID.pdf", "national-id"],
  ["my ID (2).jpg", "national-id"],
  ["MyNationalID.png", "national-id"],
  ["IDFront2.png", "national-id"],
  ["both IDs.pdf", "national-id"],
  ["nid1.jpg", "national-id"],
  ["Identification.pdf", "national-id"],
  ["student_id_card.jpg", "national-id"],
  ["residence permit.pdf", "national-id"],
])("takes %s for a %s the lock is offered for", (name, kind) => expect(namesIdentity(name)).toBe(kind));

it.each([
  "video.mp4",
  "ideas.pdf",
  "grid.png",
  "David.jpg",
  "Idea.pdf",
  "midterm.pdf",
  "COVID test.pdf",
  "visa.pdf",
])("sees no passport or ID in the name %s", (name) => expect(namesIdentity(name)).toBeUndefined());
