# Vyara Drive 3D — Gujarat Open World (PWA / Mobile Ready)

A realistic 3D open-world Indian driving game built with **Three.js**, **Vite**, procedural CanvasTextures, synthesized Web Audio API sound, and custom 4-wheel suspension physics.

## Features
- **Open-World Vyara, Gujarat Map:** NH-53 Highway, Toll Plaza, Dhaba, Vyara Railway Station, Surti & DNC Market, City Shops, River (Nadi), Lake (Talav), Saputara Ghat Road & Hilltop Viewpoint, Peaceful Village (Gam) with playable Safe House, and Sea Beach Coast.
- **Vehicles & Hijacking:** Ferrari 458 Rally (`ferrari.glb`), Rugged 4x4 SUV, Street Sports Coupe, plus enterable AI Indian Highway Trucks, GSRTC ST Buses, and Auto-Rickshaws.
- **Realistic Characters & NPCs:** Custom Avaturn human GLB (`model.glb`) player with Idle, Walk, Run, and Swimming/Drowning (`O₂` bar) + 29 `SkeletonUtils.clone` pedestrians across Gam, Vyara City Market, Sea Beach, and Hill Station with 150m distance culling and vehicle avoidance.
- **Gameplay:** Missions & `₹` Cash economy (`localStorage`), Wanted Level & Police Chase AI, Day/Sunset/Night cycle, working headlights, Monsoon Rain mode, Nitro Boost (NOS), stunt ramps, and GTA-style GPS routing.
- **Mobile / APK Ready (PWA):** `manifest.json` (`fullscreen` + `landscape`), icons (`192px` & `512px`), network-first `sw.js`, HUD Fullscreen toggle, and anti-pinch/pull-to-refresh touch hardening.

## Quick Netlify Deploy
1. **Option 1 (Direct ZIP Upload):** Download `vyara-drive-3d-netlify.zip` from the **[Releases](../../releases/latest)** page and drag-and-drop it onto [app.netlify.com/drop](https://app.netlify.com/drop).
2. **Option 2 (1-Click GitHub Deploy):** In Netlify, click **Add new site → Import an existing project → GitHub** and select `vyara-drive-3d` (`netlify.toml` is preconfigured).

## Local Development
```bash
npm install
npm run dev
npm run build
```
