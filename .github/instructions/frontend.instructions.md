---
name: "Frontend UI Guidelines"
description: "Use when creating or editing frontend React components or styling with Tailwind CSS."
applyTo: ["src/components/**/*.tsx", "src/app/**/*.tsx"]
---

# Frontend UI Guidelines

## Tailwind CSS Guidelines
- **Consistent Tokens:** Use the established CSS custom properties from `src/app/globals.css` (e.g. `var(--radius)`, `var(--muted-foreground)`). Do not hardcode ad-hoc HEX/RGB values.
- **Class Ordering:** Follow a logical order for utility classes (Display/Layout → Sizing → Typography → Colors → Interactions/Effects) to keep class names readable.
- **Shared Primitives:** Reuse the components in `src/components/ui/` (button, card, input, label, select, textarea) instead of re-styling raw elements.

## Motion
- No animation library is installed. Use CSS transitions (`transition`, `hover:`, `active:` utilities) for interactive feedback.
- Do not add Framer Motion or other UI dependencies without explicit approval.

## Component Structure Boundaries
- Add `"use client";` at the top of a file *only* when using React hooks (`useState`, `useEffect`) or DOM event listeners. Rely on App Router Server Components by default for static containers and layout wrappers.
