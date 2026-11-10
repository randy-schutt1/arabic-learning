# UAT Test Plan — Arabic Learning

**App name:** Arabic Learning · **Version:** v0.1.0 · **Testers:** owner (learner); teacher (reviewer) · **Test date:** _when v0.1 is ready_

## Purpose
To confirm that an adult can learn to read Arabic and make a basic self-introduction with the app, that progress is honest and follows them between devices, and that the teacher can control what content reaches learners.

## Pre-test setup
- **Devices:** iPhone (Safari, added to the Home Screen) and the owner's Mac (Safari or Chrome)
- **URL:** the hosted Vercel URL; locally, `./start.sh`
- **Setup:** a fresh profile with a passphrase; the teacher code issued to the teacher
- **Data:** none. Testing starts from zero.

## Test scenarios

| ID | Scenario | Steps | Expected result | Actual | Status | Notes |
|---|---|---|---|---|---|---|
| UAT-001 | First run | Open the app on the phone, then create the profile "Me" with a 15-minute goal | Today shows "Start: F1.L01" within 2 s | | | |
| UAT-002 | First lesson | Complete F1.L01 with audio | Every Arabic item has audio and a source label; feedback after every step; the lesson shows "familiar" | | | |
| UAT-003 | Resume | Close the app at step 4 of a lesson, then reopen it | The lesson resumes at step 4 with no answers lost | | | |
| UAT-004 | Wrong-answer path | Answer deliberately wrong | The error message names the problem, plays the correct answer, and the item returns later in the lesson | | | |
| UAT-005 | Typed Arabic | Do a `dictation` step with the in-app keyboard | Correct answers are accepted per the grading mode; wrong ones are shown with a diff | | | |
| UAT-006 | Speaking | Do a `read_aloud` step | Record, play back beside the model, self-rate; nothing is uploaded | | | |
| UAT-007 | Tracing | Do a `trace_letter` step | The stroke guide is shown; the learner self-checks good or retry | | | |
| UAT-008 | Locking | Try to open Unit 1 before the checkpoint | Locked, with "Pass the Foundations checkpoint" and a link | | | |
| UAT-009 | Daily review | Come back the next day | Today leads with due reviews; the session is capped at the goal | | | |
| UAT-010 | Delayed mastery | Pass a lesson's items again after 2+ days | The lesson turns "mastered" (gold) only then | | | |
| UAT-011 | Remediation | Make the same error type 3 times within 7 days | A remediation pack appears on Today; passing it clears the pack | | | |
| UAT-012 | Checkpoint | Take the Foundations checkpoint | The score per area is shown; pass opens Unit 1, fail gives targeted remediation and a 24 h retake | | | |
| UAT-013 | Unit 1 dialogue | Complete U01.L05 | The learner can ask مِنْ أَيْنَ أَنْتَ؟ and answer with their own country and nisba | | | |
| UAT-014 | Qur'an Bridge | Complete U01.QB | Tanzil text in Amiri Quran with the credit shown; no TTS audio on Qur'anic text | | | |
| UAT-015 | Unit 1 test | Take the Unit 1 mastery test | Pass rule ≥ 80% overall and ≥ 70% per skill applied; a retake draws different items | | | |
| UAT-016 | Sync | Study on the phone, then open the Mac and enter the passphrase | The same progress and the same due reviews | | | |
| UAT-017 | Backup | Export, create a new profile, import | Identical progress | | | |
| UAT-018 | Teacher review | The teacher opens the app with their code and approves one item and returns one with a note | The decisions are recorded; after the owner pulls, commits and deploys, the approved item is live and the returned item is not | | | |
| UAT-019 | Draft never leaks | Look for a returned or draft item in the learner app | It doesn't appear; its lesson shows "awaiting teacher review" | | | |
| UAT-020 | Update while open | The owner deploys while the phone app is open mid-lesson | No reload mid-lesson; the new build appears on the next safe screen | | | |
| UAT-021 | Mobile layout | Use every screen at phone size and with large text | Nothing is clipped, including harakat | | | |
| UAT-022 | Forge Portal | Launch from the portal card | The app opens | | | |

## Bugs found

| Bug ID | Description | Severity | Steps to reproduce | Status |
|---|---|---|---|---|
| | | | | |

## Final UAT decision
- [ ] Approved
- [ ] Approved with minor issues
- [ ] Not approved
- [ ] Needs rework

## Notes
