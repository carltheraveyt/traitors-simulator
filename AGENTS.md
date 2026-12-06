# Development instructions

This is a local-first, dependency-free Node ESM project. Keep it runnable with Node >=22 using npm start and npm test. Never import the user's paused earlier season or infer/reveal its hidden roles.

## Invariants

- Hidden role assignment, future votes, recruitment decisions and pending murders live on the server only. Every API season response goes through engine.project(). Do not send secret data and merely hide it with CSS.
- Mystery mode is fixed after start. It reveals murdered players as Faithful at the public breakfast ritual, ordinary banishment roles, and all roles at final outcome. Living players stay concealed. Final-day/fire-pit banishments do NOT reveal roles. Pending victims remain in public counts and portraits with no role until breakfast. Existing murdered players also have public roles when reading older saves. Private events must never enter the mystery feed.
- Use node:crypto for random assignment, shuffling and simulated decisions. Never use Math.random for game rules.
- An advance is a validated transition, not an arbitrary phase override. One mission per day, bounded money, no dead voters, no dead murder targets, shields block murder but not banishment, no early dagger.
- The dagger can be awarded once per season only. Keep durable award history after it is consumed; older saves must not regain an already-awarded dagger.
- Reveal ballots one by one with a reason while participants remain seated. Commit the complete secret ballot before the first reveal; do not reroll on refresh.
- No night murder after recruitment. The sole remaining Traitor uses a face-to-face recruit-or-be-murdered ultimatum when recruitment rules apply outside the final. Recruitment is prohibited on the last night before the final-day breakfast.
- From final-day breakfast onward no shields, recruitment or murders. After the last scheduled Round Table, all leave then return for the fire-pit endgame. Lock satchel choices server-side, reveal one by one with reasons: all green ends, any red repeats banishment without role reveal. Exactly two remaining ends automatically. Any surviving Traitor takes the pot; otherwise surviving Faithful share. Never use parity victory.
- Murdered portraits are removed at breakfast then restored with an X before the Round Table. Status remains murdered. Use explicit public portraitState, never infer that a restored portrait means an active voter.
- The first murdered portrait is dropped, then picked up on the next advance. Persist the ceremony step; the public victim must no longer be stored as an unrevealed pending murder. Do not repeat this for later victims.
- A setup import creates a new independent draft, never a browser-provided running secret state.
- Start again copies allowlisted roster fields and rules into a separate fresh draft. Preserve every name/photo including eliminated contestants, clear all gameplay state and roles, retain the original save, and never auto-advance the copy.
- Persist before acknowledging a mutation. Serialize changes and enforce revisions. Keep data/ private and out of source control, ZIPs and static routing.
- Admin and viewer capability keys are different. Viewers cannot mutate; neither endpoint may expose raw state or role-bearing backups in mystery mode.
- Keep original branding and graphics. Do not embed BBC/TV show logos, host likenesses, unlicensed imagery or copyrighted scripts.
- All dialogue is clearly labelled simulated. Templates substitute allowlisted public values, never execute user code.

## Changes

Run npm test and npm run check after meaningful rule/server changes. Extend tests for a new privacy or state-transition edge case. Use the browser to verify layout, upload/cropping and key journeys when changing the UI. Update docs for changed defaults or contracts. Retain the simple engine/transport/storage boundaries rather than adding a framework without need.
