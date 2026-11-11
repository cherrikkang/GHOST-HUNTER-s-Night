# GHOST HUNTER’s Night

Vite + vanilla TypeScript. The current page is **only the intro** based on the supplied 2880 × 1800 composition. No later pages, forms, or game features are mounted.

## Commands

```sh
npm install
npm run dev
npm run build
```

The development server is not started automatically.

## Original artwork

Files in `public/intro/` are byte-for-byte copies of the three supplied PNG sources. No image generation, recoloring, cropping, or re-encoding was applied.

| Asset | Role | SHA-256 |
| --- | --- | --- |
| `room.png` | Fixed full-screen background, 2880 × 1800 | `aa1f618a4e6719d45b5db95eee41d23bc608953945fb6b659b15217891050356` |
| `title-ghosts.png` | Title and ghosts move together, 1891 × 1184 | `221efeb2b856d93f662bc9bdda76946faf37147f88aa08fe892cd8d6987c5275` |
| `click-anywhere.png` | Bottom prompt, 604 × 68 | `f530aae313e7fbf3be5c3b582274b7d6dcbe8499b41ea8949ac1bcb9d7cdc8cf` |

The first image is the composition reference, not a flattened page background. The room covers the viewport without distortion; foreground elements sit inside a contained 8:5 composition so they remain visible at any viewport ratio. On portrait screens the prompt is larger for readability. Original title slant is preserved, with only a gentle ±0.45° sway over 6.8 seconds. The prompt pulses over 3 seconds without disappearing. Reduced-motion preferences disable the looping animations.

Click/tap anywhere (or Tab then Enter/Space) to fade out over 850ms. A dark, empty stage remains. Reload to see the intro again. `mountIntro()` emits `intro:dismissed` on its host after the fade, as a future integration point; it does not open any other screen.

## Structure

- `src/main.ts`: current entry point.
- `src/features/intro/screen.ts`: isolated intro lifecycle and dismissal.
- `src/styles.css`: replacement intro styles and proportional layout.
- `src/features/id-card/`, `src/core/`: previous modules retained but not mounted/imported by the intro.

## Restore the previous experiment

The previous ID setup is saved at commit `ba2d8a1aa6a61a37807f935263d86a2a4433bbb9` and branch `backup/pre-intro-2026-11-11`.
A separate repository bundle is stored next to this project at `../ghost-hunters-night-before-intro-2026-11-11.bundle`.

To inspect the previous version without changing this checkout:

```sh
git worktree add ../ghost-hunters-night-id-backup backup/pre-intro-2026-11-11
```
