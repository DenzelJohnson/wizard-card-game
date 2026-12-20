# Phase 10 · Gauntlet opponents

The [eleven opponents](../research/gauntlet.ts) test how a strategy responds
to specific habits. Each uses its own hand and the public table. Bids remain
secret until play starts. These are scripted behaviors. Their performance
does not measure how well a model plays against people.

Call `personality(style, view, random, intensity)` with a seeded random
generator. At each decision, intensity sets the chance of using the style.
Zero reproduces Advanced. One, the default, always applies the rule below.
The rule can agree with Advanced, and Advanced handles all other decisions.
For example, `gambler:0.55` in the [research adapter](../research/gauntletPolicy.mjs)
attempts to raise the bid in 55% of hands.

| Style | Decision rule |
| --- | --- |
| Gambler | Raise the bid by one, up to the hand size. |
| Coward | Lower the bid by one, down to zero. |
| Bully | Try to take every trick, even after making the bid. |
| Saboteur | When the current trick winner can still make their bid, try to deny them a needed trick or leave them an unwanted one. |
| Hoarder | Until the final two cards, save trumps and Wizards when possible. Spend trump before a Wizard if forced to choose. |
| Sprinter | Use strong cards to win early, then resume Advanced once the bid is met. |
| Accountant | Cap the bid at the number of Wizards, aces and trump kings or queens. |
| Wildcard | For one decision in four on average, sample uniformly from distinct legal options. |
| Chameleon | Use Gambler in rounds 1–3, Hoarder in 4–6, Coward in 7–9 and Saboteur from round 10. |
| Beginner | Bid by counting strong cards and play by raw strength, even when a Wizard has already won the trick. |
| Opportunist | Use Saboteur only when the current trick winner has the highest public score, including ties. |

Run `npm run test -- research/gauntlet.test.ts` to check legal choices,
private bids, seeded behavior and examples for each rule.
