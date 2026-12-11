# AURA — The Architecture of Light

**A concept project.** AURA is a fictional perfume brand, made as an independent portfolio piece. It has no client, no real product and no sales. The shop at the end is a demo and takes no orders.

Live site: https://pro017146-creator.github.io/aura/

## Concept

One flacon, one room, one day. Light is the design language: it sets each composition and reveals the object. It also carries the brand mark.

- **Signature.** Light passing through the flacon throws a portrait of it onto the wall: a faint glass block and a rose arch, the shape of the liquid chamber. Moving the cursor moves the sun. The portrait travels along the wall and comes into focus beside the flacon, behind the wordmark ΛURΛ, whose A letters have no crossbar. On a phone, the flacon stands inside its own arch of light. A finger, a slider or tilt moves it.
- **Scroll is time.** Morning at 07:12, noon at 12:40, dusk at 19:05. Each hour is shot with its own camera set-up:
  - morning: a wide, cold, airy shot;
  - noon: a macro through the glass;
  - dusk: a low, dark shot with amber backlight.

  Each change of camera is a cut made by a blade of light.
- **The object.** A museum view of the flacon: it turns on scroll, by hand or with buttons. Below it, two macro details, one framed by the arch.
- **Finale.** The camera pulls back out of the glass, and the dusk light focuses into the word AURA on the stone.
- **Acquire.** A quiet still life with the box, one column of facts, one action. It is clearly marked as a demo.

## Craft and technique

- **3D.** Every image is our own Blender 5 Cycles render, scripted (`blender/scene.py`).
  - The flacon, cap, box and room are all modelled in code.
  - Light linking keeps every highlight where it is meant to be.
  - The light portrait is a gobo spot whose pattern is drawn in code (`scripts/gobo.py`).
- **Web.** Vite, GSAP ScrollTrigger and Lenis.
  - The renders play as frame sequences on a canvas with a bounded decode cache, at about 50 MB peak memory on desktop and 15 MB on phones.
  - Frames cover the screen by focal point and are never stretched: 2:1 renders on desktop, 9:16 on phones.
- **Type.** Bodoni Moda with Instrument Sans, both self-hosted under the OFL. The wordmark is drawn as vector outlines (`scripts/wordmark.py`).
- **Access.** The site works without JavaScript and in reduced motion, and it still opens when frames fail to load. The light can be moved from the keyboard. Tilt is only switched on by the visitor.
- **Lighthouse** on desktop and mobile: 100 / 100 / 100 / 100.

## Files

- `behance/01.jpg` … `behance/10.jpg`: the Behance boards, 1920 px wide, in order:
  1. cover;
  2. concept;
  3. hero;
  4. brand;
  5. object;
  6. the light signature;
  7. three chapters;
  8. phone;
  9. finale;
  10. credits.

  They are made from `case/behance.html` by `node scripts/behance.mjs`, after `node scripts/case.mjs`.
- `cover.jpg`: desktop hero with the phone in front.
- `desktop-0*.jpg` (1920×1080) and `phone-0*.jpg` (390×844 @2x): seven screens on each.
- `aura-reel.mp4`: a 23-second reel showing the light, then the scroll through the day to the shop.

Behance title: **AURA — The Architecture of Light**. Fields to fill: Web design, Creative development, Motion design, 3D visualisation. Say in the description that this is an independent concept.
