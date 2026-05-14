---
name: "Frontend UI Guidelines"
description: "Use when creating or editing frontend React components, styling with Tailwind CSS, or adding Framer Motion animations."
applyTo: ["src/components/**/*.tsx", "src/app/**/*.tsx"]
---

# Frontend UI Guidelines

## Tailwind CSS Guidelines
- **Consistent Tokens:** Use the established CSS custom properties and variables from `src/app/globals.css`. Ensure consistency with existing theme tokens rather than hardcoding ad-hoc HEX/RGB values.
- **Class Ordering:** Follow a logical order for utility classes (e.g., Display/Layout -> Sizing -> Typography -> Colors -> Interactions/Effects) to keep class names readable and maintainable.
- **Glassmorphism / Gradients:** Rely on predefined utilities or patterns (like `HolographicCard` and `GradientMesh`) whenever they fit, to match the rest of the application's visual density.

## Framer Motion Patterns
- **Standard Timing:** For consistent "feel" across the app, default to a smooth standard duration and curve unless instructed otherwise (e.g., `transition={{ duration: 0.4, ease: "easeOut" }}`).
- **Micro-interactions:** Interactive components (buttons, links, active cards) should typically include `whileHover` and `whileTap` visual feedback scaled appropriately (e.g., `<motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>`).
- **Mount Animations:** Standard page or section entrances should use `initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}` layouts.

## Component Structure Boundaries
- Include `"use client";` at the top of the file *only* when utilizing Framer Motion, React hooks (`useState`, `useEffect`), or DOM event listeners. Rely on App Router Server Components by default for static containers and layout wrappers.
