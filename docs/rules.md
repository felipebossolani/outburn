# Rules and references

## The game in one paragraph

You are a vampire driving west. One number rules everything: the **lead**, the
distance in meters between the car and the sunrise line. Drive fast and it
grows; brake or leave the road and it shrinks. At zero, you burn. The score is
the distance driven.

## What the references taught us

These notes are in our own words. No code, table, road, sprite or sound was
copied. Where a reference disagrees with the design brief, the brief wins.

| Source | Status on 2026-12-31 |
|---|---|
| https://extentofthejam.com/pseudo/ | Read in full |
| https://codeincomplete.com/articles/javascript-racer-v1-straight | Redirects to jakesgordon.com, read there |
| https://codeincomplete.com/articles/javascript-racer-v2-curves | Redirects to jakesgordon.com, read there |
| https://codeincomplete.com/articles/javascript-racer-v3-hills | Redirects to jakesgordon.com, read there |
| https://en.wikipedia.org/wiki/Out_Run | Read in full |

- **Projection.** The road is a list of short segments. Each edge is scaled by
  focal length over depth. No rotation is needed, because curves are faked.
- **Curves.** Each segment stores a bend strength. Adding it up once gives the
  slope of the road, and adding that up again gives its sideways shift. Taking
  into account how far the car is inside its segment avoids jitter.
- **Hills.** Heights are projected for real. Drawing from near to far while
  remembering the highest row reached hides what lies behind a crest. Objects
  are drawn in a second pass and cut at that row.
- **Easing.** Bends ease in, hold and ease out. Hills use one smooth ease.
- **Outward push.** It grows faster than steering does as speed rises. That
  gap is what makes the player lift before a hard bend.
- **Dirt.** It slows the car only down to a floor, so nobody gets stuck.
- **Scenery.** Distant layers slide against the bend.
- **The classic.** OutRun was designed by Yu Suzuki (Sega, 1986). Its road
  forks near the end of each stage and leads to five endings. It was praised
  for its speed and for making the player feel capable. We keep that intent:
  a mistake costs time, never the run by itself.

## Rules

- The simulation runs at a fixed 60 steps per second, on integers only.
- `generate_stage(seed, index, difficulty)` is the only road generator, for both modes.
- **Bends.** Outward push is `curve * speed^2`. Easy bends hold at any speed,
  medium ones need a slight lift, hard ones need a real lift or the brake.
- **Dirt** slows the car and leaves less than half of the steering.
- **The sun** gains speed every second. It never falls more than 750 m behind,
  which counts as a 100% lead. Below 20% the driver smokes. At zero the driver
  turns to ash and the empty car rolls to a stop.
- **Blood.** A safe bag is one charge. A risky one, between two cars or on the
  outside of a bend, is two. Passing very close to a car gives an eighth.
- **Turbo.** One charge is a burst of a little over two seconds.
- **Crashes.** A car costs a lot of speed. A roadside object makes the car
  tumble, then puts it back in the middle, briefly untouchable.
- **Traffic.** Slow cars, trucks that signal before changing lanes, and garlic
  trucks that drop crates. Garlic cuts the grip for two seconds. Traffic never
  closes every lane at once.
- **Forks** are announced at least five seconds ahead. The dashed amber sign is
  the short, dangerous way; the plain one is longer and safer.
- **Tunnels** are short and rare. The sunrise line stands still while the car is inside.
- **Road of the Day.** The seed is the UTC date, or `?seed=`. It has no end.
- **Night Drive.** Fifteen stages in a triangle, five deep, five endings.

All values live in [`src/tuning.blood`](../src/tuning.blood).
