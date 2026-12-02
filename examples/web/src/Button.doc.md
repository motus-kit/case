---
status: stable
links:
  Pattern: https://www.w3.org/WAI/ARIA/apg/patterns/button/
owner: Design system
since: 0.1
---

Use a button for an action on this page. Use a link to go somewhere else.

## Tones

- **normal** for the main action. One per view.
- **quiet** for the ones beside it, like _Cancel_.
- **danger** when the action can't be undone. Say what goes in the title: `Delete 3 files`, not `OK`.

## Variants

Every tone and state, as it renders.

## Accessibility

A real `<button>`, so it takes focus and answers Enter and Space. Keep `title` short and say what happens; a disabled button is skipped by Tab.
