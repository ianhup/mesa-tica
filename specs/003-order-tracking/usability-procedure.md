# Usability Procedure: SC-003

**Target** (spec SC-003, one-pager C NFR 2): at least 9 of 10 test users with basic smartphone
skills say the current status and whether to go pick up the order within 15 seconds, without help.

**Status**: not measured. There are no test users yet (research R12, constitution I). This
procedure was written before any tracking page code, and it is run as written when test users exist.

## Who takes part

- 10 people with basic smartphone skills: they can open a link from a message and read a web page
  on their own phone.
- People who have never seen Mesa Tica's tracking page or its designs. Not the developer, and not
  anyone who helped write the spec, plan or tasks.
- Each person uses their own phone and its usual browser. Note the phone and browser.

## Setup before the sessions

1. Start the demo server with the open clock and a fresh database:
   `DATA_DIR=$(mktemp -d) npm run setup` (with `LUIS_PASSWORD` and `ELENA_PASSWORD` set), then
   `DATA_DIR=<same dir> TEST_NOW=2026-11-30T17:30:00Z npm start`, reachable from the phones.
2. Build the demo orders of `../005-design-system/data-model.md` "Demo set": place #1 to #5 on `/`
   and keep each confirmation's tracking link, then sign in on `/staff` as luis and move #2 to
   Preparing, #3 to Ready, #4 to Collected and #5 to Cancelled with the reason "We ran out of rice
   today. Sorry!". #1 stays Received.
3. Put the five links in a message each person can open on their phone, one link per message,
   labelled only "Link A" to "Link E". Shuffle which order each letter opens for each person, and
   write the shuffle down before the session.

## The task

Read this aloud, word for word, before the first link:

> "You ordered lunch from Mesa Tica for pickup. I will ask you to open a link to your order. When
> it opens, tell me what is happening with your order, and whether you should go and pick it up
> now."

Then, for each of the five links in turn, say "Please open link A" (then B, C, D, E). The person
may read the task again on a printed card. The card holds only the task text.

## Timing

- Time each link on its own with a stopwatch.
- Start when the page has finished loading (the status shows), not when the link is tapped, so a
  slow connection doesn't count against the page.
- Stop when the person has said both things: the status in their own words, and yes or no to
  "go and pick it up now".
- Record seconds. If 15 seconds pass, note "over 15 s" and count that link as a fail.

## Correct answers

The words may be the person's own; the meaning must match.

| Order | Status | Go and pick it up now? |
|---|---|---|
| #1 | Received (the restaurant has it, not started) | No, not yet |
| #2 | Preparing (being made) | No, not yet |
| #3 | Ready | Yes |
| #4 | Collected (already picked up) | No |
| #5 | Cancelled | No |

## What counts as help

Any of these turns the link into a fail, even if the answer is right and in time:

- telling or showing the person where to look on the page, or what a word means;
- answering a question about the page ("Does Ready mean I can go?", "Is this the status?");
- pointing, nodding, or touching the phone;
- scrolling or zooming for them.

These are **not** help:

- reading the task again when asked, or pointing to the printed card;
- saying "Answer as you would at home" or "I can't answer that during the task";
- fixing a problem with the phone or the connection itself. Restart that link once it works.

## Pass mark per person

A person passes only if, for all five links, the status and the pick-up answer are both correct,
said within 15 seconds, without help.

## Pass mark for SC-003

SC-003 is met when **at least 9 of the 10 people pass**. Fewer than 9 is a fail: write down which
status and which words caused trouble, change the page, and run the procedure again with 10 new
people.

## Notes to take during each session

Write only what the person does and says about the page. Don't write their name or any other
personal detail; give each person a number from 1 to 10.

- which link took longest, and where on the page they looked first;
- any wrong answer and what they said;
- whether they scrolled before answering;
- anything they said out loud about the page.

## Results

| Person | Phone and browser | Received (s) | Preparing (s) | Ready (s) | Collected (s) | Cancelled (s) | Help given? | All correct? | Result | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 2 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 3 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 4 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 5 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 6 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 7 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 8 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 9 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |
| 10 | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | not measured | |

**SC-003 result**: not measured (0 of 10 people done).
