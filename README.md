# The Quiet Table

A working, original social-deduction season simulator. Build a cast, upload and crop their portraits, choose spectator or mystery viewing, and advance a simulated season one scene at a time. All characters in the example cast are fictional. Narration and dialogue are configurable templates and rule-based simulation, not footage, transcripts, or claims about real people.

**The earlier ChatGPT season is not included, resumed, reset, or changed.** This project starts new independent seasons and contains no information about that season's hidden roles.

## Run on your computer

Clone this repository or extract the source archive, then install Node.js 22 or later. There are no third-party packages to install and no build step.

For a quick Windows start, double-click **Start Simulator.cmd** and keep its window open while playing. Open [http://127.0.0.1:3000](http://127.0.0.1:3000). For development in VS Code:

1. In VS Code, choose **File → Open Folder** and open the cloned or extracted project folder containing `package.json`.
2. Open the terminal in that folder.
3. Run:

   ```powershell
   npm.cmd start
   ```

4. Open [http://localhost:3000](http://localhost:3000).

On macOS/Linux, `npm start` works. Stop the server with Ctrl+C. `npm run dev` restarts the server when source files change. Refresh the browser after frontend changes. VS Code also includes a **The Quiet Table: server** launch configuration for debugging.

## Play

Create a season, edit the cast and rules, and save the setup. Choose **Mystery** to conceal the randomly assigned Traitors, or **Spectator** to see their identities and private scenes. Begin the season, then advance through arrival, blindfold selection, breakfast, the day's mission, debate, individual seated votes, banishment, midnight and the night decision. Pause and return later whenever you want.

To reset with the same people and photos, choose **Start again** in the season header, review the copied cast and rules, then choose **Create fresh season**. It creates a separate fresh draft with the whole roster restored, £0, unused advantages and no assigned roles. **Open the gates** starts Day 1 with a new secure role draw. The previous season stays saved.

The gallery keeps banished portraits with a large X. A murdered portrait is removed at the public breakfast ceremony, then returns before that day's Round Table with an X; the player remains eliminated. Only Faithful players can be murdered, and their Faithful roles are publicly confirmed at breakfast. Living players' roles remain secret in mystery mode. A mystery viewer cannot learn the pending victim or their role from the portrait wall or player count at night. Previously murdered players in existing saves also receive their public Faithful labels after updating.

For the first murder only, the host drops the portrait after revealing the victim, then picks it up and crosses it on the next advance. The dagger can be awarded **once per season**, used at that evening's vote, and is never reissued.

Use a season's read-only viewer link to watch it elsewhere while the admin advances it. A localhost link works only on this computer; online sharing requires hosting or an explicitly configured local network server. Viewer links inherit the season's chosen viewing mode. They do not grant control. Modes are locked once roles have been assigned.

Seasons save on the server after every successful change. This browser remembers its access keys; keep the admin link somewhere private if you want to reopen a season in a different browser. Setup export/import copies the roster and rules into a new draft. It does **not** export a running season or hidden roles. To move running saves, stop the server and copy the private `data/` directory together with your access links.

## Included rules

The [rules reference](docs/RULES.md) describes defaults, constraints and simulation choices. Configurable settings include starting Traitor count (default three), £100,000 prize cap, missions by day, shield quantities and duration, a delayed one-time dagger, recruitment, special murder days, and public narration. There is one mission per played day before fire-pit voting begins; the fire-pit endgame adds no extra days or missions.

The special four-round shield workshop is reusable on any scheduled day. Blindfold intervals allow hidden sabotage and construction of the shared shield. Completing that shared shield banks a **single £13,000** by default, within the prize cap. Individual completions award murder protection, except on the final day when no shields are in play. Mystery viewers see public results; spectators also see the private action.

The final murder happens before the final-day breakfast. There is no recruitment on that last night. Final-day banishments do not reveal roles. After the last scheduled Round Table everyone leaves, then the finalists return to a fire pit and a table of gold coins. Each submits an **End Game** (green) or **Banish Again** (red) satchel. The host reveals each choice and reason individually. Unanimous green ends the game; any red means another banishment without a role reveal. At two finalists the game ends automatically. Any surviving Traitor takes the pot; otherwise the surviving Faithful share it.

## Develop and verify

```powershell
npm.cmd test
npm.cmd run check
```

The built-in Node test runner covers transitions, secrecy, recruitment, shields, voting, completion, HTTP authorization, concurrency and persistence. No test dependency or service is needed. See [architecture](docs/ARCHITECTURE.md), [API](docs/API.md), and [deployment](docs/DEPLOYMENT.md). `CONTRACT.md` records implementation interfaces. `AGENTS.md` gives Codex the invariants to preserve.

| Path | Purpose |
| --- | --- |
| `public/` | Browser interface, roster editor, portrait cropper and styles |
| `server/engine.js` | Rules, secure randomness, transitions and safe viewer projection |
| `server/app.js` | HTTP routes, authorization, validation and static files |
| `server/store.js` | Private, atomic season persistence |
| `test/` | Engine and HTTP regression tests |
| `data/` | Runtime saves; private, ignored by Git, never served as static files |

## First-version scope

This version runs a season with simulated contestants and host-controlled progression. It does not yet provide account registration, human contestant seats, live chat, generative dialogue, payments, or multi-server storage. Viewer links and a separate admin interface work today. The engine and storage boundary are intended to support those later additions without moving secret roles into the browser.

Host this version as a **single Node process with durable private storage**, behind HTTPS. Static-only hosting cannot keep roles secret. The deployment guide includes a Docker option and Render configuration, plus the next steps for accounts and a database.

For Pterodactyl, upload the source files from your checkout and follow the [Pterodactyl setup guide](PTERODACTYL-SETUP.md). Run `node index.js` or `npm run start:pterodactyl` from the server root; `index.js` automatically uses the allocation and container bind address. Ordinary source `npm start` remains localhost-only. If you already have a dedicated **Traitors-Simulator-Pterodactyl.zip** export, you can upload and unarchive that instead.
