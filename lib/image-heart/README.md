# Image Heart

A WebGL cloud of photos arranged on a 3D heart (or a sphere). It rotates slowly on its own, you can drag it to spin it with inertia, and cards lift slightly on hover. Built with three.js, and the whole thing renders in a single draw call.

## What's in the folder

| File | What it is |
|---|---|
| `index.html` | Minimal example: a full-screen heart. Start here. |
| `image-heart.js` | The WebGL component. Keep `shape.js` alongside it. |
| `playground.html` | Tuning page with sliders for every setting. **Copy settings** gives you the options object to paste into your code. |
| `img/` | The 36 example photos (00.jpg–35.jpg). |

## Run it locally

ES modules don't load from `file://`, so serve the folder:

```bash
cd image-heart
npx serve .          # or: python3 -m http.server
```

Then open `http://localhost:3000` (or `:8000`).

## Put it on a website

1. Copy `image-heart.js`, `shape.js` and your images to the site.
2. Make `three` importable. On a plain HTML site, use the import map from `index.html`:
   ```html
   <script type="importmap">
     { "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js" } }
   </script>
   ```
   With a bundler (Vite, Next.js, Astro…), run `npm i three` instead; the `import * as THREE from 'three'` line then resolves automatically.
3. Give it a container with a size, then create it:
   ```html
   <div id="heart" style="width:100%; height:80vh"></div>
   <script type="module">
     import { createImageHeart } from './image-heart.js';
     const heart = createImageHeart(document.getElementById('heart'), {
       images: ['img/00.jpg', 'img/01.jpg' /* … */],
     });
   </script>
   ```

**React / Next.js:** create it in a `useEffect` and return `heart.destroy` as the cleanup. In Next.js, make it a client component (`'use client'`).

## Options

| Option | Default | Meaning |
|---|---|---|
| `images` | `[]` | Image URLs. Cross-origin images need CORS headers. |
| `shape` | `'heart'` | `'heart'` or `'globe'` |
| `globe` | `1` | Overall size. 1 fills the container; lower is smaller; above 1 bleeds past the edges. |
| `count` | `40` | Number of photo cards. Images repeat when there are fewer images than cards. |
| `size` | `0.4` | Card size relative to spacing (0.3–0.95). |
| `variance` | `0` | Random size variation (0–0.8). |
| `speed` | `-0.04` | Idle rotation. The sign sets the direction; 0 turns it off. |
| `sens` | `0.5` | Drag sensitivity. |
| `fade` | `0` | How much cards on the back fade into the background (0–1). |
| `desat` | `0` | How much cards on the back turn black and white (0–1). |
| `curve` | `0` | 0 = cards flat to the screen; 1 = cards follow the surface. |
| `tilt` | `0` | Resting tilt (about −0.5 to 0.5). |
| `lift` | `0.4` | Hover lift amount (0–2). |
| `hoverScale` | `1 + lift × 0.18` | Size multiplier on hover. Set to `1.5` to enlarge photos by 50% without changing how far they lift. |
| `background` | `'#000000'` | Canvas colour and the target colour for `fade`. |
| `transparent` | `false` | Transparent canvas. Set `background` to your page colour so the fade still matches. |
| `seed` | `7` | Layout seed. Change it for a different arrangement. |
| `onSelect` | `null` | `(cardIndex, imageIndex) => {}` runs on click (for example, to open a lightbox or link). |

## API

```js
const heart = createImageHeart(el, options);
heart.set({ speed: 0.1, count: 120 });   // change any option live
heart.destroy();                          // removes the canvas, listeners and GPU memory
```

## Tips

- **Make the heart shape read better:** use more cards (`count: 100–150`) and add a little `fade` (0.3–0.6) so the back half recedes.
- **Performance:** each image is downsized to 400 px inside one texture, so 500 px source images are enough. Rendering pauses off-screen, in background tabs, and when nothing is moving.
- **Accessibility:** idle rotation turns off when the visitor has reduced motion enabled in their OS. The component is decorative, so give the section a heading or an `aria-label` that describes it.
- **Mobile:** horizontal drags spin the heart. Vertical swipes scroll the page as normal.
