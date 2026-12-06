# Rules and simulation choices

This is a reusable new-season engine. It deliberately contains no ongoing-season cast, pot, elimination history or secret roles from the referenced conversation.

## Setup

| Setting | Default | Bounds / effect |
| --- | --- | --- |
| Cast | Fictional example roster | 6–30 players; names required; series and biography optional |
| Viewing mode | Mystery | Mystery or Spectator; locked at start |
| Starting Traitors | 3 | 1 to the smaller of 5 or floor((cast size−1)/2) |
| Prize cap | £100,000 | £0–£10,000,000; only whole pounds; never exceeded |
| Black arrival vehicles | On | Optional arrival scene |
| Shields per mission | 1 | 0–10, also bounded below starting cast size; schedule can override |
| Shield duration | 1 night | 1–3 nights, including the day it was won |
| Dagger available from | Day 6 | Day 2–30; 0 disables it; no early award |
| Final-day threshold | 5 remaining | 3–6, bounded below starting cast size; evaluated publicly at breakfast |
| Recruitment | On | Recruitment rules replace a regular murder |
| Plain-sight murder | Day 4 | Day 2–30, earliest eligible night; 0 disables it |
| Face-to-face murder | Day 6 | Day 2–30, earliest eligible night; 0 disables it |
| Day schedule | Automatic missions | Override one mission per day, days 1–30; duplicate days rejected |

Rules and roster can be edited while the season is a draft. They lock after start to prevent changing viewing mode or rerolling hidden roles in an active game. Pause does not unlock setup. Exporting a setup and creating a new draft is the supported way to try a variation.

**Start again** offers a direct fresh-start route with the same names, portraits, biographies, series and rules. It includes eliminated contestants too, creates new player/season identifiers, and resets money, roles, eliminations, shields, dagger history and episode progress. The original run remains saved; creating the copy does not advance either game.

## Day cycle

Arrival → blindfold selection → breakfast arrivals → public murder portrait ritual → one mission → seated debate → locked ballots → one seated vote and reason per advance → banishment and role reveal → midnight return to lodges → private night decision → next breakfast.

Breakfast reveals every surviving player's arrival before announcing the missing victim and removing their portrait. Only Faithful players can be murdered, and the host publicly confirms the victim was Faithful at this ritual. The pending victim still appears active with no role to a mystery viewer until this ceremony; spectator private scenes can show the murder earlier. Living roles remain hidden in mystery mode, including any newly recruited Traitor. Before that day's Round Table, the portrait returns with an X and its Faithful label. Its owner remains murdered and cannot vote or participate. Previously murdered players in older saves also show their public Faithful roles after updating.

The first murdered player's portrait has a two-step ceremony. Once all survivors are seated, the host reveals the victim, takes the portrait down and drops it. The next advance has the host pick it up, cross it and carry it away. Pause/reload preserves that order. Later murders use the normal removal ceremony; the dropped-photo moment does not repeat.

Each new day has exactly one mission. Standard missions have three simulated stages and award a proportion of their maximum reward. The four-round shield workshop is a separate mission type, not an extra mission. Missing schedule days receive an automatic standard mission; there is no empty day that accidentally bypasses the mission rule.

## Shields and dagger

Shields prevent murder for the configured nights, including special murders. They never prevent banishment. A mission can override the usual number of shields. Awards cannot go to eliminated players. Completed shield statues are eligible for workshop shields up to the configured limit. From the final-day breakfast onward all shields are cleared and none can be awarded, regardless of schedule or remaining duration.

The dagger is a public extra vote awarded **at most once per season**, no earlier than the configured day. Its holder's ballot counts twice at that day's table and is consumed after the vote. After that, the dagger is out of play for the rest of the season. It is never reissued by later missions. Setting its day to 0 disables it. A fresh season resets its one-time availability; older saved games retain evidence of a previous award when upgraded.

## Voting

All active players are seated; the host stands. Each player votes for somebody else and explains their choice. Faithful bots choose without consulting the role map. Traitor bots can use their private information. These are simplified bot strategies with template reasons, not sophisticated personality agents.

All ballots are generated and saved before the first reveal. Refreshing cannot reroll them. Only revealed ballots reach the browser. A tie is resolved by a public secure random draw among the tied players; the result is explained in the banishment scene. Before the final day, the banished player reveals their role. From the last scheduled Round Table on the final day onward, banished players leave without revealing. Their portraits stay on the wall crossed out.

## Night

A standard murder targets an unprotected active Faithful and is delivered by letter. Plain-sight and face-to-face variants each run once, on or after their configured day. Recruitment or a fully protected cast defers a special murder to the next eligible night; the earliest due variant takes priority. The final murder occurs before the final-day breakfast; there are no murders later that day or during fire-pit voting. Public viewers learn the result at breakfast. No second kill is added to a recruitment night.

Outside the final, after a Traitor is banished, surviving Traitors may recruit a Faithful instead of murdering. Acceptance is simulated (70% for an ordinary invitation). With one Traitor remaining, recruitment uses a face-to-face ultimatum: accept (75% simulation chance) or be murdered. A refusal still respects an active shield. The sole-Traitor rule also supports seasons configured with just one starting Traitor. Recruitment can be disabled in setup. On the last night before the final-day breakfast, Traitors may only murder; they cannot recruit even with one or two remaining.

If no Traitors remain, no night murder or recruitment occurs. The season still follows the public final-day and satchel rules; it does not reveal that the hidden team is gone. If all Faithful are protected, there is no valid murder target. The public night scene does not reveal whether the secret decision was recruitment, a blocked murder, or a kill.

## Finale

The final day starts when the breakfast ceremony confirms a cast at or below the configured threshold. The preceding night allows the last murder, with recruitment disabled. All shields are cleared from the final-day breakfast onward. The final-day mission still runs once, but cannot award shields. The final scheduled Round Table banishes one player without revealing their role, then everyone leaves the room.

The finalists return to the Round Table, now with a small fire pit in the middle. A table at the reveal spot holds gold coins representing the prize fund. Each finalist's chest contains two satchels: **End Game**, which burns green, and **Banish Again**, which burns red. Each submits one satchel to the host's bag.

The choices are committed on the server. The host then reveals each finalist's satchel individually and asks why they selected it. The simulation supplies an explicitly fictional reason. If everyone chooses green, the game ends and surviving roles are revealed. If anyone chooses red, all remaining finalists vote to banish again; the banished player leaves without a role reveal. The surviving finalists repeat the satchel process.

Exactly two remaining finalists ends the game automatically, without another satchel ballot. The surviving players reveal their roles. If any is a Traitor, the surviving Traitor or Traitors take the whole pot. Otherwise the surviving Faithful share it. There are no additional days, missions, shields, recruitments or murders during the fire-pit endgame. Traitor parity alone does not end the season.

With a low final-day threshold, a final murder can leave just two at breakfast. Automatic ending then takes priority: there is no extra mission or Round Table after only two remain. The director advances to present the final reveal, without any further game decision.

## Narration

Edit arrival, breakfast, debate and midnight templates in setup. Supported substitutions are `{day}`, `{season}`, `{pot}`. No code runs in a template, and hidden game fields are not accessible. All generated dialogue is labelled as simulated. This build is an original game platform inspired by social-deduction conventions; it includes no licensed show artwork, real host or copied scripts.
