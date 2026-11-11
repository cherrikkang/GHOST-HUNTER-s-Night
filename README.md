# GHOST HUNTER’s Night

Vite + vanilla TypeScript. The current experience contains the supplied **intro and second menu scene**. Later destination pages, forms, and game features are not mounted.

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

Click/tap anywhere (or Tab then Enter/Space) to fade the intro out over 850ms. The menu then fades in over 700ms against the same fixed room background. The menu preloads behind the intro, and its controls remain disabled and inert through the reveal, preventing the intro click or a delayed touch click from activating a menu button. Reload to see the intro again.

## Second menu scene

The layout follows the supplied `2번째 장면` reference: title on the left, signal above four independent image buttons on the right. Narrow portrait screens stack the title above the buttons; all artwork keeps its aspect ratio and stays within the viewport without scrolling.

`public/menu/` contains unchanged copies of `signal.png`, `hunter-id.png`, `weapon.png`, `hunt.png`, and `archive.png`. The signal source is rendered in two complementary SVG masks (`fixed-mask.svg`, `wave-mask.svg`). Only the central waveform layer receives short, randomly spaced 180–280ms visual bursts every 2.4–7.2 seconds. The gold decorations and pillars remain fixed. No sound is played. Hidden tabs suspend bursts, and reduced-motion preferences disable them.

Button hover uses brightness 1.09 and a centered transform adding 3px to total width (about 1.5px per horizontal edge) over 200ms without changing layout. Pressing slightly shrinks and darkens the button. Touch, keyboard, pointer cursors, and visible keyboard focus are supported.

`mountMenu(host, { onSelect })` accepts a future action callback. The host also emits `menu:select` with detail `hunter-id`, `weapon`, `hunt`, or `archive`. Clicking currently leaves the menu visible; no destination screen is invented.

## Structure

- `src/main.ts`: current entry point.
- `src/features/intro/screen.ts`: isolated intro lifecycle and dismissal.
- `src/features/menu/screen.ts`: menu reveal lifecycle, action hooks, signal effects.
- `src/styles.css`: intro/menu styles and proportional layouts.
- `src/features/id-card/`, `src/core/`: previous modules retained but not mounted/imported by the intro.

## Restore the previous experiment

The previous ID setup is saved at commit `ba2d8a1aa6a61a37807f935263d86a2a4433bbb9` and branch `backup/pre-intro-2026-11-11`.
A separate repository bundle is stored next to this project at `../ghost-hunters-night-before-intro-2026-11-11.bundle`.

To inspect the previous version without changing this checkout:

```sh
git worktree add ../ghost-hunters-night-id-backup backup/pre-intro-2026-11-11
```
