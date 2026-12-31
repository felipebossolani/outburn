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
