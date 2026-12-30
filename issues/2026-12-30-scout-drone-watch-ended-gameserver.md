---
kind: contradiction
---

# Notification_observation_update.ended says to subscribe again when a scout drone's watch ends

Gameserver 0.845.0. Cached spec `openapi.json` `info.x-gameserver-version` is `v0.850.0`.

## False statement

`openapi.json` `Notification_observation_update.ended` says: "True on the last update of the watch at poi_id: you left that POI, or the drone in drone_id left it or was lost. Subscribe again to watch your new POI. Omitted otherwise."

`ws.md` section 6.4, the `ended` row, copies that sentence, including "Subscribe again to watch your new POI."

That "Subscribe again" sentence follows both causes, including when the drone in `drone_id` left or was lost. For that drone the pilot has not moved to a new POI, and `subscribe_observation` does not restart the drone's watch.

## Cached statements that disagree

`changelog.json` 0.845.0: "A drone's last update has `ended: true` when the drone moves away, is recalled or is lost." "`unsubscribe_observation` stops your own watch and those of all your drones. A script that still runs `SUBSCRIBE` starts again and sends the full list."

`docs/drones.md`, Actions: "The watch ends with `ended: true` when the drone leaves the POI, is recalled or is lost. It is safe to run `SUBSCRIBE` every tick." The same page says scripts that still run `SUBSCRIBE` start again, and "If you had a watch of your own, start it again too."

`ws.md` section 6.4, the `observation_update` prose: "`ended: true` comes when the drone leaves the POI, is recalled, is destroyed or goes adrift." "A script that still runs `SUBSCRIBE` starts its watch again and sends the full list."

## Change

On `Notification_observation_update.ended`, do not say "Subscribe again to watch your new POI" for the drone in `drone_id`. Say that drone's watch ended because the drone moved away, was recalled, or was lost, and that a script that still runs `SUBSCRIBE` starts that watch again. Keep "subscribe again" for the watch from `subscribe_observation`, when `drone_id` is omitted. Use the same sentence in the `ws.md` `ended` row.
