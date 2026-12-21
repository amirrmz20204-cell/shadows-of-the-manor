# سایه‌های سرا — Shadows of the Manor

A first-person 3D horror game for the phone browser and desktop, and as an Android APK.
Built with **Three.js 0.170** (WebGL2, real-time shadow maps, HDR post-processing with UnrealBloom + a custom horror grade pass).
Everything is bundled locally, so the game runs offline and inside the Android WebView.

- **Play in the browser:** https://amirrmz20204-cell.github.io/shadows-of-the-manor/
- **Android APK:** see the [Releases page](https://github.com/amirrmz20204-cell/shadows-of-the-manor/releases/latest) (`shadows-of-the-manor.apk`)

## The game

You wake up at midnight in your grandfather's old manor. The front door is locked with three seals and something tall and dark is sleeping in the corridor.
Explore the foyer, corridor, living room, dining room, kitchen, bathroom, library, nursery and master bedroom. Find the fuse, restore the power, collect the three keys, and escape before the Shadow catches you.

- First-person exploration of a nine-room mansion with working doors, windows, furniture, flickering lights, portraits and dust.
- Flashlight with battery (spare batteries are hidden in the rooms). The beam stuns the Shadow, but drains the battery fast.
- The Shadow hunts with sight and hearing: it patrols, investigates noise (running, doors, pickups), chases you, opens doors and searches your last known position. It turns away from your flashlight beam for a few seconds. Look for the pale eyes.
- Hiding spots: three wardrobes and the space under the four-poster bed. If the Shadow saw you hide, it will pull you out.
- Objective chain: fuse → fuse box → library key → library → bedroom key → master bedroom → master key → hold **تعامل** at the front door to escape.
- Jump scares: an apparition in the corridor and the Shadow's attack when it catches you.
- All sound is synthesised at runtime with the Web Audio API (ambient drone, wind, thunder, creaks, whispers, heartbeat, footsteps, monster growls, jumpscare stinger) and placed in 3D with HRTF panners.
- Full Persian RTL interface with the bundled Vazirmatn font (SIL OFL 1.1).
- Menu, settings (quality, look sensitivity, volume, vibration, invert Y), how-to-play, pause, death and ending screens are all touch-friendly.

## Controls

| Action | Phone (touch) | Desktop |
| --- | --- | --- |
| Move | Left half of the screen: dynamic joystick | `WASD` / arrow keys |
| Look | Drag anywhere on the screen | Mouse (click to lock the pointer; dragging also works) |
| Interact / take / open door / hide | «تعامل» button | `E` |
| Run (toggle) | «دویدن» button | `Shift` (hold) |
| Crouch (toggle) | «خم شدن» button | `C` / `Ctrl` |
| Flashlight | «چراغ‌قوه» button | `F` |
| Pause | Pause button (top-left) | `Esc` / `P` |

The touch layer blocks scrolling, pinch zoom and double-tap zoom.

## Performance

- Pixel ratio is capped per quality tier (high 1.75, medium 1.3, low 1.0).
- All static geometry is merged per material, so the whole mansion renders in a few dozen draw calls.
- Only the flashlight casts shadows (1024 map on high, 512 on medium/low).
- The frame rate is sampled every 1.6 s; if it stays below 27 fps the quality steps down automatically (high → medium → low) with a short notice.
- Rendering and audio pause when the tab/app is hidden; the menu backdrop renders at ~30 fps.
- Quality tiers: auto / high / medium / low (auto starts at medium on touch devices and high on desktop).

## Project layout

```
src/index.html, src/style.css   UI, Persian RTL layout, HUD and touch controls
src/js/main.js                  renderer, post-processing, state machine, objectives, HUD, adaptive quality
src/js/world.js                 mansion layout, merged geometry, doors, props, pickups, lights, collision, line of sight
src/js/textures.js              CC0 texture loading + procedural texture/portrait fallbacks
src/js/player.js                touch + keyboard/mouse controls, movement, flashlight battery, stamina
src/js/monster.js               the Shadow: model, BFS pathfinding, perception, doors, stun, attack
src/js/audio.js                 procedural Web Audio engine with 3D positional sound
build.mjs                       fetches CC0 textures with curl, optimises them with sharp, copies fonts, bundles with esbuild → dist/
android/                        minimal Android WebView wrapper (WebViewAssetLoader, full screen, offline assets)
.github/workflows/android.yml   builds the web bundle, deploys GitHub Pages, builds the signed APK and publishes the Release
```

## Build locally

```bash
npm install
npm run build      # → dist/  (needs network for the Poly Haven CC0 textures; falls back to procedural textures if offline)
npm run serve      # http://localhost:3000
```

`dist/` is a fully static, offline-capable site: `index.html`, `style.css`, `fonts.css`, `fonts/`, `js/game.js`, `tex/`.

## Android APK

The workflow `.github/workflows/android.yml` runs on every push to `main`:

1. `web` builds `dist/` (with the CC0 textures) and publishes the GitHub Pages artifact.
2. `deploy` publishes it to GitHub Pages.
3. `apk` copies `dist/` into `android/app/src/main/assets/www`, builds `assembleRelease` with a throwaway keystore generated in the runner, uploads the APK as an artifact and attaches `shadows-of-the-manor.apk` to the `v1.0.0` GitHub Release.

The APK is signed with a throwaway key (not a store key), so it is fine for direct installation and testing.

## Licences

Game code © Amir, MIT. See [CREDITS.md](CREDITS.md) for every third-party asset and its licence.
