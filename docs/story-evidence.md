# Midnight Files · authoring an investigation

The player sees a prompt, an evidence viewer, a silent scene excerpt on request, the original records and a separate answer control. Each episode keeps its own evidence. The same interaction order applies to a short case and a longer editorial draft.

## What to prepare for each stage

| Field | Requirement |
| --- | --- |
| Identity | Stable episode ID and one-based stage number in the catalogue. Reference only one episode. |
| Observation | A fact the player can inspect. Supply the equivalent accessible record in every supported language. Keep the answer, later evidence and ending outside the viewer. |
| Views | Two to six individually selectable diagrams. Label with units, an inventory ID or a neutral mark. Show all candidates with equal emphasis. Keep their original order for comparison, including distractors. |
| Scene | A reviewed interval in that episode’s own film. Use a motion detail related to this act, such as a shelf, lock, seat or clock. Keep the jump and the solution outside the excerpt. Distinguish atmosphere from evidence. A player must be able to solve the problem without motion or sound. |
| Interaction | Allow switching, pinning a reference and zooming independently of submitting an answer. Preserve timing, accessible alternatives, and the player's previous evidence. |
| Outcome | Show feedback after submission. A final recap can display earlier discoveries, with the full resolution and membership offer only after the final answer. |

## Public implementation

The free catalogue is in `midnight-adventures.js`. Add one entry per stage under its exact episode ID in `midnight.js` → `exhibits`. The renderer receives only a slide index. This example compares two independent observations of a dial.

```js
[0.32, 2.06, ["A", "B"], i =>
  dot(160, 69, 54, "#102334", "#69e6d9") +
  stroke(160, 69, i ? 197 : 145, 35, "#ffc477", 3) +
  label(160, 108, ["A", "B"][i])]
```

The four positions are the start and stop time in seconds, the view labels and the static SVG drawing function. Draw inside 320 × 138. Only use reviewed local artwork and escaped literals. Do not insert player content or remote markup. The labels, stage fact and visual choices must agree with the question record. Review every diagram at phone size, including views without a correct answer. Never style the winning item differently. Inspect the end of the shot at normal speed before accepting a new master. Use the exact film revision from `game-films.js` for both the main player and scene viewer.

## Checks before release

The website workflow runs `tests/midnight_adventures_browser_test.cjs` on both builds across ten languages. It rejects missing stage bindings, invalid ranges, unusable or identical views, premature results, gaps in accessible records, layout overflow and changes to scoring or premium access. Keep no preload on question entry. Verify the real clip with range requests, closure at its stop time, cancellation, an unavailable video and a rapid change of stage. Test muted and reduced-motion settings. Run `python -m unittest tests.test_film_sources` after any media change. Register sources and the new file hash in the matching film ledger. One footage ID cannot be shared by different titles.

For a longer case, the same reviewed excerpt may cover the contiguous stages in a single act. Each question still needs its own evidence views and complete text alternative. Keep private source files, manuscripts, assets and answer keys out of the public tree and mobile package. A member service should send only the current authorized stage and previously earned evidence. Offline review files must never serve as a production content endpoint.
