# Spec Kit prompts

The Spec Kit commands used for Mesa Tica, with the full prompt and the context each one was given.

Model: Claude Opus 5.5, high effort, in Claude Code. Spec Kit 1.4.5.

## 1. Constitution

Branch: `01-constitution`

```text
/speckit-constitution Write the constitution for Mesa Tica, a pickup ordering app for one restaurant. The starting point is our Project 2 work in docs/project2/ (the 12 diagrams and the one-pagers A to C). Features can add to it, but they should not drop anything it promises unless I say so. These are the rules I want:
1. Tests first. Every requirement gets a test, and the test is written before the code.
2. Accessibility. Every page works with a keyboard and a screen reader.
3. Privacy. We never ask customers for their name, phone or email, and tracking links stay private.
4. Simple stack. Use as few libraries as possible.
5. A good look. The design matters as much as the features. Desktop first, then mobile.
Requirements are written as "The system shall" and "The system shall not". The app is in English only.
```

Context: `docs/project2/`, which is the Project 2 hand-in as it was: the 12 diagrams with their README, the one-pagers A to C, and the Project 2 README with the design choices.

Default output: `.specify/memory/constitution.md` version 1.0.0, five principles, a baseline section, quality gates and governance.

What I changed after the default:

| Commit | Change | Why |
|---|---|---|
| `aa245f4` | MUST became shall and shall not | My requirements use shall, so the rules use the same words. |
| `254af2f` | I am the only owner | The project is solo. |
| `39a0f66` | Screen reader pass once per page, before the hand-in | A VoiceOver pass for every feature repeats the same check many times. |
| `1675ae7` | Version 1.1.0: my Project 3 additions are approved | The specs do not have to ask again for search, tags, stock and the rest. |
| `dcfce4c` | Added the Project 2 prompts folder | The diagrams README points to it for the API routes. |
| `57f2707` | Moved the one-pagers to `docs/project2/context/one-pagers/` | The Project 2 README paths now work as they are. |
| `a57d8b6` | Class diagram: new fields and ProblemNote | The additions need fields Project 2 did not have. |
| `dcfd910` | Version 1.1.1: rewritten in my own words | Same rules and numbers, plainer words. |
