# The Quiet Table — Pterodactyl setup

## Quick setup

1. Select your existing **Node.js** egg/server. Node 25 is compatible; Node 24 or 26 LTS is recommended for ongoing hosting. Do not use a Minecraft/Java egg or the Windows launcher.
2. Stop the server. Upload the project files from your cloned or extracted source folder using Pterodactyl's Files page or SFTP. `index.js`, `package.json`, `public/` and `server/` must appear directly in the server root, normally `/home/container`, without an enclosing project folder. If you already have a dedicated **Traitors-Simulator-Pterodactyl.zip** export, uploading it and choosing **Unarchive** is an alternative.
3. On Startup, set the **main file / JavaScript file** to **`index.js`**. If you can edit the startup command, use **`node /home/container/index.js`**, or run **`npm run start:pterodactyl`** from the server root. Ordinary source `npm start` remains localhost-only; only the dedicated hosting export configures `npm start` for Pterodactyl. No build step or extra Node packages are needed.
4. Start the server. It reads the allocated **`SERVER_PORT`** automatically and listens on **`0.0.0.0`** inside the container. No manual port or host editing is required.
5. Wait for **`The Quiet Table is ready`** in the console. Open the allocated IP address and port shown by your provider, or your configured HTTPS domain. `0.0.0.0` is the listen address, not a browser address. The Pterodactyl Panel's own address is not the simulator's address.

If the egg has a **user upload / USER_UPLOAD** option, enable it. Leave **auto update / AUTO_UPDATE** disabled and repository/package fields empty when uploading files, so an installer or Git pull does not replace them.

## Startup alternatives

| Panel option | Value |
| --- | --- |
| Main file | `index.js` |
| Custom startup command | `node /home/container/index.js` |
| npm startup from source | `npm run start:pterodactyl` |
| npm startup in the dedicated hosting export | `npm start` |
| Shell startup | `sh /home/container/start.sh` |
| Ready / startup done text, if configurable | `The Quiet Table is ready` |
| Health check | `/api/health` |

Some generic eggs wrap the main file in TypeScript tooling. If you get an extension/ts-node error, use the explicit `node /home/container/index.js` command or ask the hosting administrator to set that command. If the app responds but the Panel stays on “Starting”, its readiness matcher must use the text above. Do not configure a second server process or PM2 cluster against the same save directory.

The provided `start.sh` has Linux line endings and works through `sh` without executable permissions. The normal `Dockerfile` is not needed inside an existing Pterodactyl Node egg.

## Domain and HTTPS

Temporary IP-and-port HTTP testing works, including roster creation and photo uploads. For online use, put the app behind HTTPS so access links, uploaded photos and game data are encrypted in transit.

Use a dedicated hostname such as `https://game.example.com`. The proxy must forward the whole hostname root (`/`) to the allocated app port and preserve the browser-facing **Host** header. Hosting only under a subpath such as `/simulator` is not supported. TLS terminates at the proxy; the Node application can remain HTTP behind it.

If your egg/admin allows extra environment variables, set **`PUBLIC_ORIGIN=https://game.example.com`**, with no trailing slash. The app still works without this optional variable when the proxy preserves Host. Do not enter your Panel URL unless that is actually the hostname serving this app.

## Saves and updates

Version **0.1.3** publicly reveals murdered players as Faithful at breakfast while keeping living roles hidden in mystery mode. Existing murdered players also show their public roles after updating. It includes **Start again** (same full cast/photos, separate fresh game), a once-per-season dagger, and the first murdered portrait's drop/pick-up ceremony. To update an existing hosted installation: stop the server, upload the updated source files or unarchive a new hosting export over the app files, **keep the existing `data/` directory**, then start again. Existing saves adapt without exposing living roles or concealed final-day banishments. No server reinstall or data deletion is needed.

The server creates a private **`data/`** folder beside `index.js`. In Pterodactyl this defaults to `/home/container/data`, within the server's persistent files. It holds saves and portraits and is not served to browsers. Keep it when updating. Back it up privately with the server stopped. Save your admin links separately; browser access keys do not automatically move between localhost and a hosted domain.

The repository source and dedicated hosting export contain **no runtime saves, personal portraits, access keys or secrets**. A new installation starts a fresh hosted library. Your local project and its saves remain on your computer. To move an existing new season later, transfer its private save with the server stopped and use its original admin link with the hostname changed to the new app address. The earlier paused ChatGPT season is not in this project and is never imported.

Optional environment variables:

| Variable | Behaviour |
| --- | --- |
| `SERVER_PORT` | Primary Pterodactyl allocation; takes precedence over PORT |
| `PORT` | Fallback outside Pterodactyl, then 3000 |
| `DATA_DIR` | Optional alternate private persistent directory; default project `data/` |
| `PUBLIC_ORIGIN` | Optional exact browser-facing HTTP/HTTPS origin |

The Pterodactyl entry point always binds `0.0.0.0`, even if the egg has a localhost HOST default. Ordinary desktop startup (`node server/app.js`) retains its localhost default.

## Verification and limits

The app has no external packages or native modules. The source checkout and dedicated hosting export include the runtime source, tests and instructions. Run `npm test` and `npm run check` if your panel offers a terminal/startup command for verification. Testing details are in `docs/VERIFICATION.md`.

This is a single-process season simulator with capability links, not an account or multi-server platform. Your actual hosting egg, allocation, HTTPS proxy and provider network still need their normal configuration. The export has not been deployed to your Pterodactyl instance.

## References

- [Pterodactyl environment variables and allocations](https://docs.pterodactyl.io/v1/guides/egg-creation/egg-variables)
- [Pterodactyl server/container model](https://docs.pterodactyl.io/v2/project/how-it-works)
- [Node.js release support schedule](https://github.com/nodejs/Release#release-schedule) — Node 25 reached end of life on 1 June 2026.
