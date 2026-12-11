# AURA — Design system

**Idea: the architecture of light.** Light builds the page. It sets the composition, reveals the object, links the chapters and carries the brand mark. Every section is a poster first. Motion only adds to a frame that already works when it stands still.

## Brand mark

- **Wordmark ΛURΛ.** Bodoni Moda outlines with the crossbars of both A removed, so the letters read as beams of light. The spacing is set optically: AU 0.07, UR 0.13, RA 0.025 em. Source: `scripts/wordmark.py`. It is always the SVG, never live text. Uses: hero, bar, acquire.
- **Symbol: the arch.** It is the arched window inside the flacon. The SVG is `M1 14V5a4 4 0 0 1 8 0v9`, stroke only.
- **The arch as light.** It appears in exactly these places:
  - hero: the flacon's light portrait on the wall (a faint glass block and a rose arch, drawn in `scripts/gobo.py`), the signature;
  - the arch that opens the object chapter;
  - the macro of the cap, framed as an arch;
  - the foil on the box;
  - the favicon.

  Never as a card shape, a button or a decoration on every block.

## Colour

| Token | Value | Role |
|---|---|---|
| `--paper` | `#EFE8DE` | pages, type on dark photographs |
| `--ink` | `#1C1A17` | type on paper |
| `--ink-soft` | `#5A5249` | secondary labels |
| `--hair` | `#CFC4B4` | rules |
| `--dusk` | `#E0783A` | the dusk accent, used once per screen at most |
| Rose (in the renders) | about `#D9776A` | the liquid; never used as a UI fill |

Photographs carry the colour. The UI stays paper and graphite. There are no gradients, no glows on UI and no gold.

## Type

| Token | Font | Size | Use |
|---|---|---|---|
| display | Bodoni Moda 400 | `clamp(96px, 18vw, 320px)` / 0.8 | hero wordmark only |
| title | Bodoni Moda 300–400 | `clamp(46px, 5.4vw, 92px)` / 0.94, −0.02em | chapter, flacon, acquire titles |
| story | Bodoni Moda 300 | `clamp(19px, 1.45vw, 23px)` / 1.4, max 30ch | chapter body |
| label | Instrument Sans | 11–12px, uppercase, 0.08–0.16em | meta, notes, captions, hints |

- **Phone:** titles 44px, story 19px/1.38, labels 12–13px.
- **Minimum size:** no text below 11px. Hints are 12px.
- **Contrast:** type on photographs only sits on dark, flat areas or on a paper page. Never over the bright glass.

## Grid and spacing

- Margin `--pad: 4vw`. Desktop uses a 12-column grid, used asymmetrically: pages hold 42vw or 55vw, and photographs bleed.
- Vertical rhythm in svh: chapters 135svh, the object 200svh, sections padded 12–20vh.
- Interactive targets are at least 40px. The 1px light slider has a 29px tall hit area.

## Screens (each one a poster)

| Screen | Composition | Light |
|---|---|---|
| Hero | monumental flacon right, wordmark bottom left; the light portrait (a rose arch with a refracted edge, no frame) stands behind the wordmark beside the flacon | the cursor moves the sun: the portrait travels along the wall and lands in focus |
| Morning | wide shot, the flacon small in a pale room, paper page left | cold, diffuse |
| Noon | macro through the glass; only a small museum label in the corner | pink, refracted |
| Dusk | low camera on dark stone; the text stands in the shadow in paper colour, no panel | amber backlight |
| The Object | museum plinth: centred, dark studio, specs as a label; ← → buttons turn it | studio |
| Details | two macros off-grid, one framed as an arch | studio |
| Finale | from inside the glass, the camera pulls back while the caustic gathers into AURA | dusk spot |
| Acquire | still life with the box, one column of facts, price, one button | quiet |

## Motion

- **Scroll is time.** One scale drives the clock, the light, the active chapter and the day line: 07:12, 12:40 and 19:05 at the chapter starts (`HOURS` in `src/main.js`).
- **Cuts:**
  - The same camera crossfades between neighbouring frames.
  - A new camera set-up is a cut. The next shot is wiped in behind a thin blade of light, never dissolved, so there is no double exposure.
  - Hero to morning uses the same blade.
- **Reveals follow each hour's light.** Morning: the low sun crosses each line left to right. Noon: the label is found through a lens, then the title rises. Dusk: the type stays still and comes up out of the shadow. The object: museum labels set down one by one. Macros: a blind drawn up. Finale: the caustic gathers into AURA. Pages close over the photograph like blinds.
- **Left out on purpose:** a custom cursor, a glow following the pointer, magnetic buttons and falling ingredients. Each one added movement without adding to the light, so they were removed in iteration 7. The clock shows only once the day has started; the hero carries a single call to action, in the bar.
- **Easing:** `power3.out` / `expo.out` for entrances, `none` for anything scrubbed.
- **Reduced motion:** stills only. No films, no reveals, no mist.

## Images

- Everything is our own Cycles renders. There are no stock images and no other people's models.
- **Placement:** frames are scaled to cover and placed like `object-position: 50% 35%`. They are never stretched. Desktop hero frames are rendered at 2:1, phone frames at 9:16, so 16:9, 16:10, 4:3 and 21:9 crop only margins.
- **Still and film:** the still `<img>` under the film uses the same placement, so the film starts exactly on it.
- **Formats:** WebP q82. Films stream through `src/frames.js` with a bounded cache.

## Interaction

- **Light (hero):**
  - mouse x;
  - finger drag on the hero;
  - the light slider (arrows, Home/End, drag);
  - tilt, only after the visitor presses "Use tilt", never asked for by surprise.
- **Object:** scroll turns it until the visitor drags. From then on the hand owns it and the hint says so. Scrolling on gives it back without a jump.
- **Spray:** click or tap on the flacon in the hero.

## Light input

One owner at a time: the slider, keys or a finger on the hero (held 6 s) outrank tilt (1.5 s), which outranks the cursor (4 s). When the owner is quiet the light breathes on its own. Tilt is switched on and off by its button only.

## Shop (a demo)

The size choice changes the label above the title, the price and the button together. The button carries a Demo tag; pressed, it says what would have been set aside and that nothing was charged. The note under it says AURA is a fictional house.

## Version

Every build names its commit in `<meta name="aura-build">` and in `/version.json`.
