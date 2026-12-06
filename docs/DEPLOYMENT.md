# Deployment

For an existing Pterodactyl Node server, use the dedicated upload ZIP and [Pterodactyl setup guide](../PTERODACTYL-SETUP.md). It includes a root entry point that reads SERVER_PORT and binds the container interface automatically.

## Recommended first deployment

Use one Node web service behind HTTPS, with a private persistent disk. Start with a limited group and keep backups. This build uses capability links instead of accounts; never publish admin links in a public post.

For Render, connect the repository as a Web Service. Set start command to `npm start`, health path to `/api/health`, and environment `HOST=0.0.0.0`. Configure a Node version >=22. This project needs no compilation or dependency installation. Attach a persistent disk mounted at `/var/data`, then set `DATA_DIR=/var/data/quiet-table`. Run a single instance.

Render requires public web services to listen on `0.0.0.0`; it supplies the port in `PORT`. See [Render web services](https://render.com/docs/web-services). Its ordinary filesystem is ephemeral, so use a persistent disk or replace the file store with a database; see [Render persistent disks](https://render.com/docs/disks). Availability and prices may change; check those pages when deploying.

The project is intentionally not deployed automatically: it is a local development deliverable with a private filesystem store. A static Sites/Pages deployment alone cannot run this server or protect secret roles.

## Docker

```sh
docker build -t quiet-table .
docker run --name quiet-table -p 3000:3000 -v quiet-table-data:/app/data quiet-table
```

Terminate HTTPS at your hosting proxy and keep the volume private. Do not run several replicas against the same JSON directory. The container runs as an unprivileged user and persists runtime data in `/app/data`.

## Environment

| Variable | Default | Use |
| --- | --- | --- |
| `PORT` | `3000` | HTTP listen port |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` only for deliberate network/hosting access |
| `DATA_DIR` | Project `data/` | Private durable saves |
| `PUBLIC_ORIGIN` | Request hostname | Optional exact external origin, e.g. `https://game.example.com` (no trailing slash), for write-origin checks behind a proxy |

Opening a localhost viewer link on another device does not connect to your machine. Hosted links must use the real HTTPS hostname. Local network access additionally needs a deliberate host binding and firewall configuration; HTTPS hosting is the recommended way to share online.

## Back up / restore

Stop the application, copy the private `DATA_DIR`, then restart. Store it securely because it includes hidden game state and personal portraits. Preserve the admin/viewer links separately. To restore, stop the service and restore that directory before restarting the same application version. Do not place backups in `public/`, source control, or a public file bucket.

## Before a broad public launch

The first version has no account login or key recovery, and disk storage is bounded by the host. Add account ownership, quotas, revocable invitations and database transactions before offering unattended public creation at scale. Add a backup/restore drill, monitoring, an explicit retention policy, and browser/device regression coverage. These are future platform tasks; the local simulator and private viewer sharing already work.
