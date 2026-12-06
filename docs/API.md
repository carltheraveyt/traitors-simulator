# API

All routes are same-origin. JSON bodies require `Content-Type: application/json`. Season routes require `Authorization: Bearer <access-key>`. URLs never take a token query parameter. API responses use `Cache-Control: no-store`.

| Method / route | Access | Body / result |
| --- | --- | --- |
| `GET /api/health` | None | `{ok:true}` |
| `POST /api/seasons` | New creator | `{name,config,players}` → `{season,adminToken,viewerToken}` |
| `GET /api/seasons/:id` | Admin or viewer | `{season,access}` |
| `PUT /api/seasons/:id/setup` | Admin, draft only | `{revision,name,config,players}` → `{season}` |
| `POST /api/seasons/:id/actions` | Admin | `{revision,type}` → `{season}` |
| `GET /api/seasons/:id/setup-export` | Admin | Reusable `{name,config,players}` only |

Actions are `advance`, `pause`, `resume`. Supply the revision most recently read; a stale revision receives HTTP 409. Read again before retrying. There is no arbitrary set-phase action, role assignment route, raw save download, or public season listing. Do not retry an advance blindly after an uncertain network result: fetch the current revision first.

The admin **Start again** interface creates a reviewed draft using the existing `POST /api/seasons` route. It copies only reusable setup fields and requests a new season/capability pair; it never overwrites the old game or sends its roles/history. Draft day 0 becomes Day 1 only after the first advance.

Season creation returns access keys once. Links `/season/:id#ADMIN_KEY` and `/watch/:id#VIEWER_KEY` carry their key in the browser fragment; the app captures it locally and removes the fragment from visible history. Both views receive the same mode-appropriate projection. Admin access adds editing/progression, not a secret-role override in mystery mode.

`season` includes public `id`, `name`, `revision`, `status`, `phase`, `day`, `pot`, `config`, `players`, `events`, `scene`, `mission`, `roundTable`, `outcome`, `finalDay`, `endgameStarted`, `endgame`. No engine-internal fields may cross this boundary. Events are chronological; an event's `kind` is useful for visual treatment, never for authorization. Internal event sequence numbers are omitted.

Player setup accepts `id`, `name`, `series`, `bio`, `portrait`. Role/status fields are ignored when supplied in setup. Portraits are cropped JPEG/PNG/WebP data URLs, at most 1 MB each; bodies and season saves have an 18 MB limit. Runtime player roles appear only when appropriate to the stored mode or a public reveal. Murdered players expose `role:'faithful'` from the breakfast ritual onward, including existing murdered players in older saves. Pending victims remain active without a role in mystery mode; living roles stay concealed. Final-day banishments keep roles concealed. Player `portraitState` is `hanging`, `removed` or `crossed`; a crossed murdered portrait remains eliminated.

Future ballots are absent; `roundTable.revealedVotes` grows one ballot at a time. During `firepit` / `endgameChoices`, public `endgame` contains `{seated,totalChoices,round,revealedChoices}`. Each revealed choice is `{playerId,choice:'end'|'banish',reason}`. The private choice array never appears. The same `advance` action commits choices, reveals individuals, and applies the unanimous-green/any-red rule at separate steps.

Errors use `{error:"readable message"}`. Typical statuses: 400 invalid setup/action; 401 missing or invalid access key; 403 viewer mutation/cross-origin request; 404 absent route/season; 409 revision conflict; 413 oversized body; 415 wrong content type; 429 season-creation limit. Creation is limited per connection address. A reverse proxy may group clients under one address; use account-based quotas for a larger service.
