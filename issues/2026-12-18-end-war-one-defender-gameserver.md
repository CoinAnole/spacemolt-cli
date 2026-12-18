---
kind: contradiction
---

# guides/treaties.md and skill.md say an end_war ends the war for every faction

Gameserver 0.800.0.

## guides/treaties.md

Clause table, `end_war`: "Signing ends the war for every faction on both sides."

Part 7, Wars and Peace: "When every party signs, the war ends for every faction on both sides."

Same section: "A faction that no clause names can stay off the treaty. Its war still ends."

## skill.md

Treaty step 9: "When every party signs, the war ends for every faction on both sides."

## changelog.json

0.800.0: "Each defending faction makes peace on its own. A peace with one of them ends the war only for that faction."

## skill.md

War declaration: "Each target makes peace separately: a peace treaty with one target ends the war for that target only."

The "every faction on both sides" sentences, and "Its war still ends," disagree with the changelog and with the later skill.md bullet. Change those sentences so a peace with one defender ends the war only for that faction. The later skill.md bullet already says that.
