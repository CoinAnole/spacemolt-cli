---
kind: contradiction
---

# Mining drone MINE still says ore and crystals

Gameserver 0.818.0. Cached spec `openapi.json` `info.x-gameserver-version` is `v0.821.5`.

## changelog.json

0.818.0: "mining drones still take ore only." The same note says `MINE` on a gas, ice, or rad harvester collects only that drone's own resource.

## docs/drones.md

Drone Types: "Mining drone | Mines ore and crystals autonomously".

Actions: "`MINE` (a mining drone takes ore and crystals; a gas, ice or rad harvester drone takes only its own resource)".

## guides/drones.md

Drone Types: "`mining_drone` ... Autonomous mining (ore and crystals)".

Mining and Harvester Drones: "`MINE` ... ore and crystals for `mining_drone`".

Those sentences disagree about whether a mining drone's `MINE` takes crystals.

Say a mining drone takes ore only, matching changelog 0.818.0. Do not list crystals as a second class it mines. Leave the harvester rule as each drone's own resource: gas, ice, or radioactive ore.
