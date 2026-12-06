# Architecture and trust boundary

The app has three independent layers: the browser renders a public projection, the engine owns the rules and secrets, and the HTTP/store layer authorizes and persists commands. A season is a private aggregate identified by a random UUID. Runtime saves are separate from the files served to browsers.

```mermaid
flowchart LR
  A[Admin browser] -->|Authenticated command + revision| B[HTTP API]
  V[Viewer browser] -->|Read-only capability| B
  B --> C[Game engine]
  C --> D[Private season store]
  C --> E[Allowlisted projection]
  E --> A
  E --> V
```

## Roles and narration

The server randomly assigns roles after setup. Spectator projections include roles and private events. Mystery projections expose public events and public role revelations only. Murdered players reveal as Faithful at the public breakfast ritual, and already-murdered players in older saves expose their roles immediately on read. Pending victims and living players remain concealed. Final-day and fire-pit banishments do not reveal roles, so projection uses an explicit revelation flag rather than treating every banishment as public. The browser never receives an initial secret role map, unrevealed ballots or satchel choices, pending murder target, or recruitment choices. Viewer-side logic has no ability to choose a mode different from the stored season mode.

Public text is generated with templates and simulation rules. A configurable template can reference public season values, never arbitrary state or executable expressions. Faithful contestants do not acquire omniscient access to the role map to decide their votes. This is a game simulation rather than an LLM orchestration layer; future model-backed narration must receive the same carefully scoped information appropriate to its speaker and audience.

## Access

Creating a season generates separate 256-bit admin and viewer capability keys. The browser stores keys for seasons it owns or has opened. Share links put keys in the fragment so they are not included in the HTTP request URL, access logs, or normal referrer headers. Requests send the captured key as an Authorization header. The server stores hashes rather than raw keys.

A capability grants anyone holding it the corresponding access, so protect the admin link like a password. This version has no email recovery or account identity. The machine/server operator can inspect private save files, as with any locally hosted application. Mystery protection is enforced against HTTP viewers, not against someone controlling the server filesystem.

## Consistency and saves

Commands use an expected revision and execute serially. Two tabs advancing the same revision result in one accepted command and one conflict, rather than skipping a scene. Saves use a temporary file and atomic replacement; the API acknowledges only after persistence. A page refresh reads the committed result rather than recomputing votes or rerolling roles.

The file store is appropriate for one application process on one durable disk. It is not distributed locking and must not be shared by multiple server instances. Stopping the server before filesystem backup produces a consistent snapshot. Back up access keys separately; the server cannot recover unhashed links from the saved hashes.

## Online accounts later

1. Add authenticated users and a seasons-to-owner/membership table. Resolve admin/viewer access in HTTP middleware; retain engine.project as the secrecy boundary.
2. Replace the store with PostgreSQL transactions using compare-and-swap revisions. Keep roles in server-only records and add audited migrations.
3. Put portraits in private object storage; authorize image access or issue limited URLs. Add per-account quotas and deletion.
4. Replace polling with server-sent events or WebSockets carrying only projected state. Give human contestants separate seat-specific projections if adding multiplayer.
5. Add recovery, revocable invites, moderation, rate limits and operational monitoring before an open public launch.

Do not provide the whole database document to a frontend SDK. Do not implement mystery mode by obscuring role labels. Admin controls can advance a mystery season without needing a role-reveal override.
