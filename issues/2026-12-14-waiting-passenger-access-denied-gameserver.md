---
kind: contradiction
---

# docs/passengers.md defines destination_access_denied without an offline station

Gameserver 0.785.0.

## docs/passengers.md

The Basics: "Before boarding, check for `destination_access_denied: true`. The destination station's access rules currently bar you from docking there."

Reading the Responses: "`destination_access_denied` | `list_station_passengers` | True when station access rules deny you docking. Otherwise omitted. Reputation and temporary closures can still prevent docking."

## openapi.json

`WaitingPassengerView.destination_access_denied`: "True when station access rules deny you docking or the destination station is offline. Omitted otherwise. Reputation and active battles are separate."

`POST /api/v2/spacemolt/list_station_passengers`: "Waiting passengers show destination_access_denied=true when station access rules deny you docking or the destination station is offline."

The guide says the flag is true only when access rules deny docking, and that reputation and temporary closures are what can still prevent docking. The schema says the flag is also true when the destination station is offline, and that reputation and active battles are separate. The operation states the same true condition as the schema. Change those two guide sentences so they match the schema. Do not leave "temporary closures".
