# Usability Procedure: SC-002

**Target** (spec SC-002, one-pager A NFR 2): at least 9 of 10 first-time test users place a
three-item order without help within 3 minutes.

**Status**: not measured. There are no test users yet (research R14, constitution I). This
procedure was written before any menu page code, and it is run as written when test users exist.

## Who takes part

- 10 people who have never seen Mesa Tica, its menu page or its designs.
- Not the developer, and not anyone who helped write the spec, plan or tasks.
- Each person uses their own usual device and browser. Aim for at least 3 on a phone and at least
  3 on a computer, and note which one each person used.

## Setup before each person

1. Start the demo server with the open clock and a fresh database:
   `DATA_DIR=$(mktemp -d) npm run setup`, then
   `DATA_DIR=<same dir> TEST_NOW=2026-11-30T17:30:00Z npm start`.
2. Open `/` in a new private window, so there is no cart or kept confirmation from an earlier person.
3. Leave the page at the top of the menu. Don't search, filter or add anything.

## The task

Read this aloud, word for word, and hand over the device. Don't show the screen first.

> "You want to pick up lunch from Mesa Tica. Please order 1 Chicken casado, 1 Cheese empanada
> and 2 Iced tea. Tell me when you think you're done."

The person may read the task again on a printed card. The card holds only the task text.

## Timing

- Start the timer when the person first touches or clicks the device after hearing the task.
- Stop the timer when the confirmation with the order number shows on the screen.
- Use a stopwatch, not the server's `submittedAt`. Record minutes and seconds.
- If 3:00 passes, note "over 3 min", let the person finish or stop, and count the run as a fail.

## What counts as help

Any of these turns the run into a fail, even if the order is placed in time:

- telling or showing the person where something is, what to press, or what a word means;
- answering a question about the page ("Is this the cart?", "Do I press this?");
- pointing, nodding, or touching the device;
- fixing something on the device for them.

These are **not** help:

- reading the task again when asked, or pointing to the printed card;
- saying "Do whatever you would normally do" or "I can't answer that during the task";
- fixing a problem with the device itself (a dropped connection, a dead battery). Restart that
  person's run from the setup.

## Pass mark per person

A run passes only if all of these hold:

1. The confirmation with an order number is shown within 3:00.
2. No help was given.
3. The order holds exactly 1 Chicken casado, 1 Cheese empanada and 2 Iced tea, total ₡7,900
   (check the order on the screen, or in the database with the order number).

## Pass mark for SC-002

SC-002 is met when **at least 9 of the 10 runs pass**. Fewer than 9 is a fail: write down where
people got stuck, change the page, and run the procedure again with 10 new people.

## Notes to take during each run

Write only what the person does and says about the page. Don't write their name or any other
personal detail; give each person a number from 1 to 10.

- where they hesitated or went back, and for how long;
- any mistake they made and whether they fixed it (for example a wrong quantity);
- anything they said out loud about the page.

## Results

| Person | Device and width | Time (m:ss) | Help given? | Order correct? | Result | Notes |
|---|---|---|---|---|---|---|
| 1 | not measured | not measured | not measured | not measured | not measured | |
| 2 | not measured | not measured | not measured | not measured | not measured | |
| 3 | not measured | not measured | not measured | not measured | not measured | |
| 4 | not measured | not measured | not measured | not measured | not measured | |
| 5 | not measured | not measured | not measured | not measured | not measured | |
| 6 | not measured | not measured | not measured | not measured | not measured | |
| 7 | not measured | not measured | not measured | not measured | not measured | |
| 8 | not measured | not measured | not measured | not measured | not measured | |
| 9 | not measured | not measured | not measured | not measured | not measured | |
| 10 | not measured | not measured | not measured | not measured | not measured | |

**SC-002 result**: not measured (0 of 10 runs done).
