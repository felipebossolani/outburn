# Decisions

Choices made without asking, always the simplest one that can be undone.

## Stage 1

- **The lead has a ceiling (750 m).** Without one, a good start would bank so
  much lead that the sun would stop mattering for minutes. The cost: the
  sunrise line is pulled along when the car is at the ceiling, so its speed is
  not strictly steady there.
- **Runs start rolling at 86 km/h.** It gets to the fun part sooner.
- **Basic touch steering is already in.** It was planned for stage 3, but
  stage 1 must be judged on a phone.
- **A simple rear-view mirror is already in.** It was planned for stage 4, but
  without it the sunrise is not on screen and the idea is not clear.
- **The title screen plays itself.** The careful test bot drives behind the menu.
- **Roadside objects are only drawn for now.** They become part of the
  simulation in stage 2, together with collisions.
- **The state lives in memory owned by JavaScript.** Blood has no mutable
  globals, so each call receives the state as a flat struct.
- **No npm packages.** Tests drive Chrome through its DevTools protocol.

## Stages 2 to 4

- **The blood tank counts in drops.** Eight drops are one charge, three charges
  fill it. A near miss gives a drop, so it needs no rule of its own.
- **Night Drive has a kinder sun.** It starts slower and gains less speed than on
  the Road of the Day, because five stages take about three minutes and every
  ending should be within reach of a decent driver.
- **Night Drive always uses the same seed.** A route map only makes sense if the
  places stay where they were.
- **The road is built up to the fork, then stops.** What follows depends on the
  side the driver takes. Each fork ends on a crest, so the missing road is never seen.
- **Bots take the safe way by default.** That keeps their numbers comparable.
- **Collisions and forks use absolute sideways positions.** Each fork shifts the
  middle of the road by 18 m, so nothing jumps when the ways part.
- **Space is now the turbo.** In stage 1 it was a second brake.
- **The share link of Night Drive carries the date seed too.** It opens the game,
  not the exact route.
- **The driver has no reflection.** The mirror shows two empty seats.
- **Tail lamps, signals and warning signs are amber.** Red belongs to the car,
  the blood and the turbo.
- **An ending is a landmark beside the road.** It uses the same shape as the
  scenery of that stage, twice life size, so no ending needs its own art.
- **The sound mutes itself outside a run.** The audio clock is suspended on
  every menu.
- **`window.outburn` exists for tests, screenshots and the video.** It can steer
  the game, so scores have no proof value. There is no leaderboard to protect.
