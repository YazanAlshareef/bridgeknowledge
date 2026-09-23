# Design System

**Last Updated:** 2025-09-23  
**Status:** Initial - Pending Implementation

---

## Overview

This document describes the evolving design system for Bridge Knowledge. The design system is flexible and will evolve through collaboration with the human developer, Claude Code, and Google AI Studio.

---

## Design Principles

1. **Clarity** - Information is easy to understand and act upon
2. **Trust** - Professional appearance that builds confidence
3. **Accessibility** - Usable by people with disabilities
4. **Responsiveness** - Works on all screen sizes
5. **Consistency** - Predictable patterns throughout
6. **Efficiency** - Minimize steps to complete tasks

---

## Typography

### Font Family

```css
/* Primary font - Inter (or system fonts as fallback) */
--font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;

/* Monospace for code */
--font-mono: 'JetBrains Mono', 'Fira Code', monospace;
```

### Font Sizes

| Name | Size | Line Height | Usage |
|------|------|-------------|-------|
| xs | 0.75rem (12px) | 1rem | Fine print, captions |
| sm | 0.875rem (14px) | 1.25rem | Secondary text, labels |
| base | 1rem (16px) | 1.5rem | Body text |
| lg | 1.125rem (18px) | 1.75rem | Lead paragraphs |
| xl | 1.25rem (20px) | 1.75rem | H4 headings |
| 2xl | 1.5rem (24px) | 2rem | H3 headings |
| 3xl | 1.875rem (30px) | 2.25rem | H2 headings |
| 4xl | 2.25rem (36px) | 2.5rem | H1 headings |
| 5xl | 3rem (48px) | 1.2 | Hero text |

### Font Weights

| Name | Weight | Usage |
|------|--------|-------|
| normal | 400 | Body text |
| medium | 500 | Emphasis, buttons |
| semibold | 600 | Subheadings, labels |
| bold | 700 | Headings, important text |

---

## Colors

### Brand Colors (To Be Finalized)

These are initial suggestions and will be refined through design collaboration.

```css
/* Primary brand color - Trustworthy blue */
--color-primary-50: #eff6ff;
--color-primary-100: #dbeafe;
--color-primary-200: #bfdbfe;
--color-primary-300: #93c5fd;
--color-primary-400: #60a5fa;
--color-primary-500: #3b82f6;
--color-primary-600: #2563eb;
--color-primary-700: #1d4ed8;
--color-primary-800: #1e40af;
--color-primary-900: #1e3a8a;

/* Secondary color - Warm accent */
--color-secondary-50: #fffbeb;
--color-secondary-100: #fef3c7;
--color-secondary-200: #fde68a;
--color-secondary-300: #fcd34d;
--color-secondary-400: #fbbf24;
--color-secondary-500: #f59e0b;
--color-secondary-600: #d97706;
--color-secondary-700: #b45309;
--color-secondary-800: #92400e;
--color-secondary-900: #78350f;
```

### Neutral Colors

```css
/* Grays for text and backgrounds */
--color-gray-50: #f9fafb;
--color-gray-100: #f3f4f6;
--color-gray-200: #e5e7eb;
--color-gray-300: #d1d5db;
--color-gray-400: #9ca3af;
--color-gray-500: #6b7280;
--color-gray-600: #4b5563;
--color-gray-700: #374151;
--color-gray-800: #1f2937;
--color-gray-900: #111827;
```

### Semantic Colors

```css
/* Success */
--color-success-50: #f0fdf4;
--color-success-500: #22c55e;
--color-success-700: #15803d;

/* Warning */
--color-warning-50: #fffbeb;
--color-warning-500: #f59e0b;
--color-warning-700: #b45309;

/* Error */
--color-error-50: #fef2f2;
--color-error-500: #ef4444;
--color-error-700: #b91c1c;

/* Info */
--color-info-50: #eff6ff;
--color-info-500: #3b82f6;
--color-info-700: #1d4ed8;
```

### Usage Guidelines

| Color | Usage |
|-------|-------|
| Primary | Primary actions, links, active states |
| Secondary | Accent elements, highlights |
| Gray | Text, borders, backgrounds |
| Success | Positive feedback, completed states |
| Warning | Caution messages, pending states |
| Error | Error messages, destructive actions |
| Info | Informational messages |

---

## Spacing

### Base Scale

Based on a 4px grid system:

| Name | Size | Usage |
|------|------|-------|
| 0 | 0 | No spacing |
| 1 | 0.25rem (4px) | Tight spacing |
| 2 | 0.5rem (8px) | Inline element spacing |
| 3 | 0.75rem (12px) | Compact spacing |
| 4 | 1rem (16px) | Base spacing |
| 5 | 1.25rem (20px) | Comfortable spacing |
| 6 | 1.5rem (24px) | Section spacing |
| 8 | 2rem (32px) | Large gaps |
| 10 | 2.5rem (40px) | XL gaps |
| 12 | 3rem (48px) | XXL gaps |
| 16 | 4rem (64px) | Hero spacing |

---

## Border Radius

| Name | Size | Usage |
|------|------|-------|
| none | 0 | Sharp edges |
| sm | 0.125rem (2px) | Subtle rounding |
| DEFAULT | 0.25rem (4px) | Standard rounding |
| md | 0.375rem (6px) | Medium rounding |
| lg | 0.5rem (8px) | Cards, inputs |
| xl | 0.75rem (12px) | Large cards |
| 2xl | 1rem (16px) | Modals |
| full | 9999px | Circular elements |

---

## Shadows

| Name | Value | Usage |
|------|-------|-------|
| none | none | Flat elements |
| sm | 0 1px 2px 0 rgb(0 0 0 / 0.05) | Subtle elevation |
| DEFAULT | 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1) | Cards |
| md | 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1) | Dropdowns |
| lg | 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1) | Modals |
| xl | 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1) | Popovers |

---

## Components

### Buttons

#### Variants

```typescript
type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';
```

#### States

- Default
- Hover
- Active
- Focus (with focus ring)
- Disabled

#### Specifications

| Property | Value |
|----------|-------|
| Font weight | 500 (medium) |
| Border radius | 0.375rem (6px) |
| Padding (md) | 0.5rem 1rem |
| Transition | 150ms ease-in-out |

### Input Fields

#### Variants

- Text input
- Textarea
- Select dropdown
- Checkbox
- Radio button
- Toggle switch

#### States

- Default
- Focus (with ring)
- Error (red border)
- Disabled
- Read-only

#### Specifications

| Property | Value |
|----------|-------|
| Height (md) | 2.5rem (40px) |
| Border radius | 0.375rem (6px) |
| Border width | 1px |
| Border color (default) | gray-300 |
| Border color (focus) | primary-500 |
| Border color (error) | error-500 |

### Cards

#### Variants

- Basic card
- Interactive card (hover state)
- School card (image + content)
- Course card

#### Specifications

| Property | Value |
|----------|-------|
| Background | white |
| Border radius | 0.5rem (8px) |
| Shadow | md |
| Padding | 1.5rem |

### Badges

#### Variants

- Status badges (success, warning, error, info)
- Category badges
- Level badges

#### Specifications

| Property | Value |
|----------|-------|
| Font size | 0.75rem (xs) |
| Font weight | 500 |
| Padding | 0.25rem 0.5rem |
| Border radius | 9999px (full) |

### Navigation

#### Types

- Top navigation bar
- Side navigation (dashboards)
- Breadcrumbs
- Pagination

#### Specifications

| Property | Value |
|----------|-------|
| Nav bar height | 4rem (64px) |
| Sidebar width | 16rem (256px) collapsed, 18rem (288px) expanded |

---

## Interaction Patterns

### Loading States

- Skeleton screens for content loading
- Spinner for actions
- Progress bars for multi-step processes

### Empty States

- Illustration or icon
- Descriptive text
- Call-to-action button

### Error States

- Clear error message
- Visual indication (red color)
- Recovery action if applicable

### Success Feedback

- Toast notifications
- Inline success messages
- Checkmark animations

---

## Responsive Behavior

### Breakpoints

| Name | Min Width | Target |
|------|-----------|--------|
| sm | 640px | Small tablets |
| md | 768px | Tablets |
| lg | 1024px | Laptops |
| xl | 1280px | Desktops |
| 2xl | 1536px | Large screens |

### Responsive Rules

- Mobile-first approach
- Single column layout below 640px
- Two columns at 768px where appropriate
- Full navigation at 1024px+
- Maximum content width at 1280px

---

## Accessibility

### WCAG Compliance

Target: WCAG 2.1 Level AA

### Requirements

1. **Color Contrast**
   - Normal text: 4.5:1 minimum
   - Large text: 3:1 minimum
   - UI components: 3:1 minimum

2. **Focus Indicators**
   - Visible focus rings on all interactive elements
   - Focus ring: 2px solid, offset from element

3. **Keyboard Navigation**
   - All interactive elements keyboard accessible
   - Logical tab order
   - Skip links for main content

4. **Screen Reader Support**
   - Semantic HTML
   - ARIA labels where needed
   - Alt text for images
   - Form labels associated with inputs

5. **Motion**
   - Respect `prefers-reduced-motion`
   - No essential information conveyed only through animation

---

## Dark Mode (Future)

Dark mode support may be added in the future. Initial design should consider:

- CSS custom properties for colors
- Dark mode variants of components
- Appropriate contrast ratios in dark mode

---

## Component Library

Components will be built using:

- React with TypeScript
- Tailwind CSS for styling
- Headless UI or Radix UI for accessible primitives
- Custom components for domain-specific needs

### Component Organization

```
components/
├── ui/                    # Base UI components
│   ├── Button.tsx
│   ├── Input.tsx
│   ├── Card.tsx
│   ├── Badge.tsx
│   └── ...
├── forms/                 # Form components
│   ├── TextField.tsx
│   ├── SelectField.tsx
│   ├── CheckboxField.tsx
│   └── ...
├── layout/                # Layout components
│   ├── Header.tsx
│   ├── Footer.tsx
│   ├── Sidebar.tsx
│   └── ...
└── [domain]/              # Domain-specific components
    ├── schools/
    ├── applications/
    └── ...
```

---

## Open Questions

1. Final brand colors and logo
2. Whether to use a component library (shadcn/ui, Mantine, etc.) or build from scratch
3. Specific illustration style
4. Icon library selection (Heroicons, Lucide, etc.)

These will be decided through design collaboration and documented here.
