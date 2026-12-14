# 🎣 Slow Life

> *A quiet 3D lakeside fishing retreat set in a misty pine valley inspired by Da Lat.*

Slow Life runs directly in your browser with Three.js and procedural Web Audio. Walk along the wooden dock, row out onto the lake, sit by the campfire, pet your dog May, and fish at your own pace under live weather and daylight.

## 🌟 Highlights

- Live Da Lat weather, daylight, and sunrise/sunset times powered by Open-Meteo, plus Local Reality and a Creative Mode for setting the time, wind, fog, or rain
- Planar-reflective water with ripples, raindrop rings, shoreline pebbles, and wind-swaying pine forests built with Three.js and custom GLSL shaders
- 12 fish species across 5 size tiers, with an unlockable collection of 5 rods, 3 lines, 4 baits, and a 4-tab angler journal
- Interactive lakeside spots including a wooden cabin with lights and a bed, a rowboat you can fish from, a campfire, coffee, Photo Mode postcards, and Zen Mode
- Procedural Web Audio soundscape for wind, lapping water, rain, birds, crickets, campfire crackles, footsteps, and reel clicks

## ℹ️ Overview

This is a browser-based 3D fishing game built with vanilla JavaScript, Three.js (r180), and Vite. All audio is synthesized in the browser with Web Audio, and progress saves locally in `localStorage`.

### ✍️ Author

Published by [@goateddhleminh](https://github.com/goateddhleminh).

## 🚀 Usage

Open the web app in a modern desktop or mobile browser and select **Chơi mới** to start a session.

- Move with `W` `A` `S` `D`, hold `Shift` to jog, and press `Space` to jump
- Look around with the mouse, press `E` to interact (chair, boat, cabin door, lights, bed, campfire, coffee, or petting May)
- Hold left-click near the shore, on the dock, or in the boat and release on the green timing zone for a `PERFECT!` cast
- Press left-click, `Space`, or tap the floating **SHAKE** button while waiting to make fish bite faster
- Click when the bobber dips to hook the fish, then hold and release left-click (or `Space`) to slide the catch bar over the wriggling fish until the green progress meter fills up
- Press `Tab` for the fish journal and gear, `H` to toggle the HUD, and `Esc` to pause or open Photo and Zen modes

## ⬇️ Installation

You can play directly in any modern browser with WebGL enabled (Chrome, Edge, Firefox, or Safari on desktop or mobile landscape). No download is required.

## 💭 Feedback and Contributing

Found a bug or want to suggest a change? Open an [Issue](https://github.com/goateddhleminh/slow-life-fishing-app/issues) on GitHub.

<details>
<summary>Run or build from source</summary>

Requires Node.js 18+ and npm.

```bash
git clone https://github.com/goateddhleminh/slow-life-fishing-app.git
cd slow-life-fishing-app
npm install
npm run dev
```

To produce a static build in `dist/`:

```bash
npm run build
```

</details>
