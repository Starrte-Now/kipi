import accountPhone from "./account-phone.ts";
import reviewConflict from "./review-conflict.ts";
import agentApproval from "./agent-approval.ts";
import agentLevel from "./agent-level.ts";
import agentProposal, { firstProject, projectProposal } from "./agent-proposal.ts";
import blockedStorage from "./blocked-storage.ts";
import company from "./company.ts";
import connectAgent from "./connect-agent.ts";
import deleteAccount from "./delete-account.ts";
import diary from "./diary.ts";
import disconnectApp from "./disconnect-app.ts";
import editNote from "./edit-note.ts";
import filesHome from "./files-home.ts";
import fits from "./fits.ts";
import firstConnection from "./first-connection.ts";
import keyboard from "./keyboard.ts";
import lockPassport from "./lock-passport.ts";
import loosenNote from "./loosen-note.ts";
import manyFiles from "./many-files.ts";
import needsYou from "./needs-you.ts";
import passkeyApproval from "./passkey-approval.ts";
import pressOn from "./press-on.ts";
import questionsHidden from "./questions-hidden.ts";
import reviewBody from "./review-body.ts";
import reviewChecked from "./review-checked.ts";
import reviewUnchecked from "./review-unchecked.ts";
import type { Scenario } from "./scenario.ts";
import sampleFiles from "./sample-files.ts";
import seededRecord from "./seeded-record.ts";
import signInAddress from "./sign-in-address.ts";
import startProgram from "./start-program.ts";
import toastClear from "./toast-clear.ts";
import typeIn from "./type-in.ts";
import uploadHandoff from "./upload-handoff.ts";

export const SCENARIOS = {
  "account-phone": accountPhone,
  "agent-approval": agentApproval,
  "agent-level": agentLevel,
  "agent-proposal": agentProposal,
  "first-project": firstProject,
  "project-proposal": projectProposal,
  "press-on": pressOn,
  "blocked-storage": blockedStorage,
  company,
  "connect-agent": connectAgent,
  "delete-account": deleteAccount,
  "first-connection": firstConnection,
  fits,
  "start-program": startProgram,
  "toast-clear": toastClear,
  diary,
  "disconnect-app": disconnectApp,
  "edit-note": editNote,
  "files-home": filesHome,
  keyboard,
  "lock-passport": lockPassport,
  "loosen-note": loosenNote,
  "many-files": manyFiles,
  "needs-you": needsYou,
  "passkey-approval": passkeyApproval,
  "questions-hidden": questionsHidden,
  "review-body": reviewBody,
  "review-conflict": reviewConflict,
  "review-checked": reviewChecked,
  "review-unchecked": reviewUnchecked,
  "sample-files": sampleFiles,
  "seeded-record": seededRecord,
  "sign-in-address": signInAddress,
  "type-in": typeIn,
  "upload-handoff": uploadHandoff,
} satisfies Record<string, Scenario>;
