# Version 0.1.3 verification

Version 0.1.3 verified on Windows with official portable Node.js **25.9.0** on 1 November 2026. Earlier desktop checks used Node.js 26.7.0. The Node 25 download was checked against the official SHA-256 checksum before use. Runtime supports Node >=22; no external packages are required.

`node --test`: **38 tests pass on Node 25.9.0**, including 24 complete randomized engine seasons inside the season-progression test. Coverage includes secure role assignment; mystery/spectator projection; hidden pending murders and future votes; pause; construction and sabotage; capped money; shields; deferred special murders; delayed/disabled dagger; recruitment; final-night murder without recruitment; final-day shield removal; concealed final banishments; individually revealed satchels; unanimous green; any red; automatic final two; portrait removal/return; HTTP authorization; stale revision conflicts; durable save/restart; cross-origin and image validation; inaccessible private files; and HTTP secrecy through the finale.

The 0.1.2 regressions verify once-only dagger awards across later missions and fire-pit votes, legacy-save migration, narration that must not consume the dagger, first-portrait drop then pickup across pause/reload without repeating, and fresh-start copies retaining all roster metadata/photos while leaving the old save byte-for-byte unchanged. The client setup helper is also checked for allowlisting and source immutability.

The 0.1.3 engine and HTTP regressions verify murdered victims publicly reveal as Faithful at breakfast (including both first-portrait steps), pending victims remain concealed during morning arrivals, living roles and final banishments remain hidden, and already-murdered legacy saves reveal their public roles on GET without changing the file. Special murder methods and full-season simulations also assert every victim is Faithful.

Pterodactyl tests verify allocation-port precedence, container binding, private save paths, invalid startup configuration, secure guest-ID generation without browser randomUUID, and actual startup/health/save via the root index.js entry point. This is a local process test under Node 25 on Windows; an actual Linux Pterodactyl container/provider has not been tested.

`npm run check`: all JavaScript syntax checks pass.

Browser checks on a separate fictional preview season:

- Create a season, reduce roster size, upload a generated test PNG, adjust the crop zoom, and save its JPEG portrait.
- Edit and save a draft; select the four-round workshop and £13,000 reward.
- Start, pause, resume, reload and retain progress.
- Advance through the workshop and individual seated votes with reasons.
- Reach the final-day Round Table, conceal its banished role, return the murdered portrait crossed, and enter the fire-pit endgame.
- Reveal an individual red satchel with its reason while other choices stay sealed.
- Open the separate viewer link; verify progression controls are absent.
- Check mobile width: no horizontal overflow in the viewer.
- Version 0.1.2: on an isolated fictional cast with a sample portrait, observe the first murder's drop, pause/reload, then pickup; open Start again and create a fresh separate draft; verify the portrait data URL is identical, all six guests are restored, £0 is shown, and no roles or scenes advance automatically.
- Version 0.1.3: on a separate fictional mystery season, verify the breakfast announcement names the victim as Faithful, the removed-portrait summary keeps that label through pickup, and living portrait cards have no role labels. The narrow layout has no horizontal overflow.

The Desktop copy starts successfully at `http://127.0.0.1:3000`; files were hash-checked after copying. Preview seasons already saved by the user were preserved in the Desktop `data/` directory. The source ZIP intentionally excludes runtime saves and access keys.

Not yet verified: hosted deployment, multiple browsers/devices over the internet, load at public scale, account-based access (not implemented), or all assistive technologies. Deployment recommendations and storage constraints are in DEPLOYMENT.md.
