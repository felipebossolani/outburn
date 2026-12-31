# Outburn

**English** | [Português](README.pt-BR.md) | [Español](README.es.md)

You are a vampire in a red convertible, driving west through the last minutes
of the night. The sun is rising behind you. If it catches you, you burn.

A browser game with a pseudo-3D road. All game rules are written in
[Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly.
Drawing and input are plain JavaScript.

**Play:** https://felipebossolani.github.io/outburn/

**Status:** stage 1 of 5. Road, car, sunrise and sky. No traffic yet.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Steer | Left / Right or A / D | Hold the left or right side |
| Accelerate | Up or W | Automatic |
| Brake | Down or S | Hold both sides |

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

## Numbers (stage 1)

| What | Value | How |
|---|---|---|
| WASM size | 12.7 KB, 5.5 KB gzipped | printed by `node tools/build.mjs` |
| Careful bot, 1,000 seeds | median 10.7 km, 100% reach 5 km | `node tools/bots.mjs 1000` |
| Bot that never brakes | median 8.3 km | same |
| First-timer bot | median 142 s | same |
| Frame rate | 59 fps, p95 frame 16.8 ms | `node tools/perf.mjs`: desktop Chrome, 390 x 844, CPU slowed 4x. Not a real phone |

## Credits

Created by Felipe Bossolani:
[X](https://x.com/felipebossolani), [GitHub](https://github.com/felipebossolani).

Inspired by OutRun, designed by Yu Suzuki (1986). Not affiliated with Sega.

MIT license. See [LICENSE](LICENSE) and
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
