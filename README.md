# Outburn

**English** | [Português](README.pt-BR.md) | [Español](README.es.md)

You are a vampire in a red convertible, driving west through the last minutes
of the night. The sun is rising behind you. If it catches you, you burn.

A browser game with a pseudo-3D road. All game rules are written in
[Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly.
Drawing, sound and input are plain JavaScript, with no dependencies.

**Play:** https://felipebossolani.github.io/outburn/

![A red convertible flees the sunrise until the light turns the driver to ash](docs/media/outburn.gif)

- One number rules the game: your lead over the sunrise. The whole sky shows it,
  and so does the rear-view mirror.
- Blood bags fill the turbo. The risky ones are worth double.
- **Road of the Day:** one endless road per date, the same for everyone.
- **Night Drive:** 15 stages, a fork at the end of each one, 5 endings.
- English, Portuguese and Spanish. Playable with a keyboard or two thumbs, with
  or without sound.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Steer | Left / Right or A / D | Hold the left or right side |
| Accelerate | Up or W | Automatic |
| Brake | Down or S | Hold both sides |
| Turbo | Space or Shift | Red button |
| Pause, mute | P or Esc, M | Pause button |

Add `?seed=XXXX` to choose a road and `?lang=en`, `pt-BR` or `es` to choose a
language.

## Build

Needs Blood **0.0.28** (pinned), clang 16+, `wasm-ld` and Node 22+.

```sh
curl -fsSLO https://raw.githubusercontent.com/anomalyco/blood/v0.0.28/tools/install/install.sh
sh install.sh --version 0.0.28
export PATH="$HOME/.blood/bin:$PATH"

node tools/build.mjs    # writes dist/
node tools/serve.mjs    # http://localhost:8080
```

If your tools carry a version suffix, set `BLOOD_CC=clang-18` and
`BLOOD_WASM_LD=wasm-ld-18`.

## Tests

```sh
blood test              # simulation rules, road properties, driving bot
node --test tests/*.mjs   # WASM module, translations, layout in headless Chrome
```

The other tools: `tools/shots.mjs` and `tools/sky.mjs` take screenshots,
`tools/card.mjs` paints the link preview, and `tools/video.mjs` films the
videos in [docs/media](docs/media) (needs ffmpeg).

## Numbers

Bots over 1,000 seeds of the endless road, from `node tools/bots.mjs 1000`:

| Bot | Median distance | Median run | Reaches 5 km |
|---|---|---|---|
| Careful: brakes and uses turbo | 12.9 km | 176 s | 100% |
| Never brakes | 9.5 km | 141 s | 98.4% |
| Never uses turbo | 9.1 km | 140 s | 99.9% |
| First-timer: slow hands, late reactions | 7.0 km | 112 s | 83.8% |

| What | Value | How |
|---|---|---|
| WASM size | 34.8 KB, 14.5 KB gzipped | printed by `node tools/build.mjs` |
| Frame rate | 59.8 fps, p95 frame 16.7 ms | `node tools/perf.mjs`: desktop Chrome, 390 x 844, CPU slowed 4x. Not a real phone |

The rules are in [docs/rules.md](docs/rules.md), the choices behind them in
[docs/decisions.md](docs/decisions.md).

## Credits

Created by Felipe Bossolani:
[X](https://x.com/felipebossolani), [GitHub](https://github.com/felipebossolani).

Inspired by OutRun, designed by Yu Suzuki (1986). Not affiliated with Sega.

MIT license. See [LICENSE](LICENSE) and
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
