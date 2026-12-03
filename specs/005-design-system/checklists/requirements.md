# Specification Quality Checklist: Design

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-11-29
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- The starting color values (hex) are design values, not implementation: they are in Assumptions so the plan can tune them as long as FR-D6-04 and FR-D6-05 pass. "CSS custom properties" appears only in Assumptions, quoting the constitution.
- The Screen States table has 85 states (menu 21, tracking 16, staff 21, menu admin 27), copied from the Screen States tables in specs 001 to 004 (78 before iteration 2 added the photo and order limit states on 2026-12-01). Every row needs a screenshot at 1280 and 390 px (170).
- Defaults taken without asking (change them in `/speckit-clarify` if wrong): light look only, no dark mode; staff board columns stacked on a phone; the opened order, admin forms and history as a panel on desktop and full screen on phone; no steps on a Cancelled tracking page (the page only gets the current status); motion of 200 ms or less; 320 px also checked for WCAG reflow.
- Validation passed on the first pass (2026-11-29).
- Changes after the default spec (2026-11-29): Playwright approved by Ian as a development-only tool for the screenshots and automated checks, never shipped, listed by the plan under Complexity Tracking; the "taken by hand" fallback removed. SC-009 to SC-011 (test users) removed, since there are no test users; the look is checked by the screenshot review and the automated checks. All items still pass.
- Items marked incomplete require spec updates before `/speckit-clarify` or `/speckit-plan`
