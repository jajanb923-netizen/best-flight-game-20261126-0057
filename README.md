# Nusa Wings — Island Hopper

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/jajanb923-netizen/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/jajanb923-netizen/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A complete original flight game for the [best flight game bounty](https://make.fun/bounty/best-flight-game-20261126-0057) on make.fun. Fly **NUSA-01**, a bush floatplane, over the tropical archipelago of Pulau Nusa, Indonesia — take off from runway 09, thread 5 golden rings in order, then land back on the same strip for a landing-quality score.

## The sortie

1. **Take off** from runway 09 on Pulau Nusa.
2. **Fly through 5 golden rings** in sequence — follow the arrow and distance readout.
3. **Land back on runway 09** — gentle, slow, wings level — for the landing score.

Fuel burns with throttle, hard landings, hills and rough ditchings damage the airframe. Empty fuel or 100% damage ends the sortie. Score = rings + landing quality + time bonus.

## Controls

| Input | Action |
|---|---|
| W / S | Throttle up / down |
| ↑ / ↓ or I / K | Pitch |
| A / D or ← / → | Bank / turn |
| Shift | Flaps (landing) |
| C | Camera (chase / cockpit / high) |
| M | Mute |
| P | Pause |
| R | Restart sortie |
| Mouse drag | Steer gently |
| On-screen buttons | Throttle / flaps / camera |

## Play it

Static files, no build step, no network request — open `game/index.html` in desktop Chrome (serve the `game/` folder with any static server, e.g. `node serve.ts` then http://localhost:8080).

## How it is built

- `game/src/terrain.js` — 5-island heightfield (seeded noise), ocean, runway 09, coastal town, lighthouse, palms; one `heightAt(x, z)` used by both rendering and collision.
- `game/src/aircraft.js` — NUSA-01 floatplane built from primitives, spinning propeller, nav lights.
- `game/src/rings.js` — the 5-ring golden gate course with pass detection.
- `game/src/physics.js` — arcade flight model: throttle/drag, stall, banked turns, flaps, runway/water/terrain collisions, landing-quality scoring.
- `game/src/missions.js` — mission state machine and scoring.
- `game/src/hud.js` — lit HUD: airspeed, compass tape, altitude/VSI, fuel/damage, artificial horizon, checklist, ring nav.
- `game/src/audio.js` — synthesised WebAudio engine, wind, chimes and impacts (no audio files).
- `game/src/shots.js` — staged screenshot presets (`?shot=start|play|ring|landing`).
- `game/src/main.js` — boot, input, cameras, game loop.
- `game/vendor/three.min.js` — vendored Three.js r160 (the only library).

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
