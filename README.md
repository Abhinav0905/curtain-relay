# Curtain Relay

One actor calls out. Can the show open with the rehearsed cast you still have?

Curtain Relay checks a proposed recast against rehearsal sign-offs, overlapping cues and measured wardrobe times. It gives the stage manager either a plan to review or the specific reason to hold the curtain.

[Try the browser demo](https://curtain-relay.abhinav-0905.chatgpt.site) or [watch the 1:40 walkthrough](https://youtu.be/bmipv_uR5c4).

## Run it

Use Node.js 20 or newer. The repository includes the demo graph. You don't need an account or an API key.

```sh
npm ci
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173), choose a callout and click **Find a recast**.

| Scenario | Expected result |
| --- | --- |
| The lead calls out | Milo covers Iris and Noor adds Bram. Milo can't keep Bram because the two roles share a 43-second cue window. |
| Thirty-eight seconds to change | Hold. The platform cue shifts 32 seconds. Noor has 38 seconds for a 60-second change. |
| The Bellkeeper calls out | Hold. Nobody else has a rehearsal sign-off for the role. |

Click a cue to inspect its time and location. **Why this works** or **Why we’re holding** gives the rehearsal and timing evidence. **Relate paths** shows the relationships behind the decision. A feasible plan can be exported as JSON.

## How it uses Relate

The local app opens [`data/production.rl`](data/production.rl) read-only with embedded Relate 1.6.0. This single file keeps the production portable and lets a judge inspect the exact graph the planner reads.

- A performer is `BOOKED_AS` a role and can be `CLEARED_FOR` other roles. A clearance carries the rehearsal and date.
- A role `HAS_CUE` entries with start and end times, a scene and a location.
- The planner queries those relationships on each run. It checks timing in JavaScript, favors the fewest role changes, then prefers the plan with more time to change costumes. What-if changes apply to the run in progress.

The static build seeds the same fictional production in memory inside a Relate WebAssembly worker. Its queries run in the browser.

## Develop and inspect

```sh
npm test       # Planner and scenario checks
npm run seed   # Regenerate the local .rl file from the fictional production
npm run build  # Build the static browser version in dist/
```

The fixture and seed statements live in [`src/production.js`](src/production.js). The Cypher reads and recast logic live in [`src/planner.js`](src/planner.js).

Curtain Relay was started December 11, 2026 for the Relate by Neo4j Hackathon. OpenAI Codex assisted with concept development, implementation, testing and demo recording. The play and cast are fictional.

Relate is distributed under [Apache-2.0](third-party/relate-LICENSE).
