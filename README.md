# Two Souls, No Control

## Separate deployments

Use the same GitHub repository for both services. Keep both root directories at the repository root so each build can import shared/model.ts and use package-lock.json. Use Node 24.

1. Create a Render Node web service with render.yaml or use build command `npm ci && npm run build:server`, start command `npm run start:server`, health path /health. Set CLIENT_ORIGIN to the exact Vercel production origin, including https://. If the domain is unknown use http://localhost:5173 temporarily. Keep one instance because room state lives in memory.
2. Import the repo into Vercel. vercel.json sets install to `npm ci`, build to `npm run build:client` and output to client/dist. Set VITE_SERVER_URL to the actual Render HTTPS origin, without /socket.io or /health. Deploy. Rebuild whenever this value changes.
3. Set CLIENT_ORIGIN on Render to the final frontend URL and restart. Separate additional allowed origins with commas. Check the backend /health endpoint and join a private room from two browsers on the frontend. Only public URLs belong in VITE variables.
4. For local split testing copy .env.example to .env and client/.env.example to client/.env.local. Run npm ci then npm run start:server and npm run dev in separate terminals. Open http://localhost:5173. Remove the local overrides for combined mode.

The optional tests/split.mjs smoke test expects a static build with VITE_SERVER_URL=http://127.0.0.1:3000 served on 127.0.0.1:5173 and a backend with CLIENT_ORIGIN=http://127.0.0.1:5173 on port 3000. Run node tests/split.mjs with both running.

Two players. One body. Absolute chaos.

## Start on Windows, macOS or Linux

Install Node.js 24 LTS with npm. Extract the ZIP, open a terminal in the folder containing package.json and run these commands individually.

```sh
npm ci
npm run build
npm start
```

Open http://localhost:3000 in a desktop browser with WebGL 2. Keep the terminal open. Stop with Ctrl+C. The Node process serves the built client and the Socket.IO endpoint. Even shared-keyboard play uses this server. No credentials, paid services or database needed.

For hot reload, keep the server running on 3000 and run `npm run dev` in a second terminal. Use the Vite URL printed there. Its socket proxy targets port 3000. Rebuild before using the production URL after changes.

Optional process environment variables are PORT (default 3000) and HZ (snapshot frequency, default 20, rounded to a divisor of 60). Example in PowerShell before npm start:

```powershell
$env:PORT = "3100"
$env:HZ = "30"
```

## First match

Choose Play → Vs CPU → Fight CPU for a single-player match. Select Easy, Normal or Hard. Both fists are equipped by default. Use WASD to move and tap or hold Left punch (J) or Right punch (K). Weapon attacks use the same buttons. In solo Campaign the right button also commands the helper to strike. Online players only see their assigned hand.


1. Choose Play → Training → Local play. Try walking forward together, then opposite directions. Try jumping onto the platform or pushing the orange dummies. Tap attacks to conserve shared stamina.
2. For separate sessions use Play → Create private room. Share the six-character code and the server address. On another device on the same Wi-Fi open http://HOST-LAN-IP:3000 using the host computer's private IPv4 address from ipconfig. Allow Node on the private network if required. Choose Join room and enter the code. Each player clicks Ready.
3. Training and Boss use two seats. For fewer than four players the host can choose Fill with AI in a private or public lobby. Everyone presses Ready again after changing this setting. Friends can take open AI seats by room code during play. Seats fill A left, A right, B left, B right. To test on one computer open fresh tabs directly at the URL. Duplicating an active tab can copy its session token.
4. Match settings apply when the host creates a room. A knockout or ring-out ends the round. At timeout the most health wins. Everyone selects Rematch to restart. AI fills a disconnected seat during combat. Rejoin in the original tab within 30 seconds to reclaim it. After that a new player can join by code. Empty rooms expire. A server restart clears all rooms.

## Default controls

|Action|Online, either role|Local blue|Local red|
|---|---|---|---|
|Move leg|WASD|WASD|Arrows|
|Aim left/right, up/down|Mouse or Q/E, T/G|Q/E, T/B|U/O, I/M|
|Punch|Left click|F|J|
|Kick|F|G|K|
|Hold grab|Right click|H|L|
|Jump|Space|Space|Enter|
|Block|Left Shift|Left Shift|Right Shift|
|Recover|R|R|P|

Change bindings under Controls by clicking a cell and pressing a keyboard key. Restore defaults restores mouse buttons too. The on-screen hints use default keys. Some keyboards miss simultaneous key presses.

Movement is fighter-relative. Move both legs forward to advance. Use unequal forward/back inputs to turn. Aim before grabbing. Hold grab close to a body or crate, then punch to throw, or let go to release. A hand can catch your own limbs. Holding both kicks or fighting over direction costs balance. Stop conflicting inputs and press recovery. Green, blue and amber indicate health, stamina and balance.

## Implementation and verification

- server/src/physics.ts builds 15 bodies per fighter with Rapier contacts, powered knee hinges, spherical joints, damped angular corrections, foot drive and chest support. The remaining joints use soft target angles and can bend beyond human limits. Movement and jump assistance are arcade-style.
- server/src/combat.ts advances the simulation. duel.ts selects weighted CPU tactics, actions.ts handles timing and impact.ts resolves physical contacts. Damage uses pre-step relative speed and contact force integrated over a step. Stronger moving parts get attack priority.
- server/src/index.ts owns rooms, seat validation, input clamping, a 60 Hz fixed step and snapshots. shared/model.ts defines common types and settings. client/src contains the React menus, Zustand state, input, Three scene, effects and interpolation.
- Run `npm test` with ports 3298, 3299, 3301, 3302 and 3303 available. Tests cover limb actions, balance, impact damage, grab and throw, joint stability and a four-client timed match with rematch. The tests launch their own server. Run `npm run build` to type-check and bundle.
- For a manual synchronization check, connect two browsers to Training, operate one side at a time, compare HP and motion, then reload one browser and confirm its original seat returns. In Duo verify that players three and four only drive the second body. Try Maximum Chaos to check self-damage.

Internet play requires a Node host with WebSocket support. Rooms and the public queue are held in one process. The game has no server migration, skill ranking or rollback netcode. The camera follows from a fixed arena direction. Audio uses synthesized impact tones. No external art assets.

## Campaign and equipment

Open Play → Campaign. Choose Solo to use the online controls for the blue side while WASD automatically alternates left and right footsteps and the helper attacks with the red hand. Local play uses the two keyboard layouts. Create private room lets two browsers cooperate. The host selects the loadout for both hands before starting. In Duo both teams use the same loadout.

| Gear | Stamina per attack | Use |
|---|---:|---|
| Fist | 9 | Punch, grab and throw |
| Sword | 12 | Long reach |
| Hammer | 19 | Heavy hit with a longer recovery |
| Shield | 8 | Bash or hold guard for extra protection |
| Ram | 26 total | Both hands hold one bar. Press punch together to drive it forward. |

Use the normal punch input for equipped attacks. Kick remains available. Choose Fist if you want to grapple. Weapon collisions can hurt your own body. One-handed gear can change ownership during combat.

Defeat the Rookie, Boxer, Kicker, Wrestler, Tank, Ninja, Berserker, Twins, Mirror and Soul Crusher before the timer expires. Both twins must fall. The final boss switches to faster attacks below half health. Earn one star for a win, two for retaining at least half your health and three for retaining at least 80%. Next level keeps the room and equipment. Progress is saved per browser origin in local storage and level locks are local to the menu. The AI uses scripted decisions. No account sync or cosmetic rewards are included.

## Characters

Choose Volt, Lynx, Atlas, Brim, Orbit or Frost under Play. Click the L or R name above the roster to edit that half. Pick the same character twice for a matching outfit. Solo and shared-keyboard choices are saved in this browser. In a private room, each player selects their own character in the lobby. Cancel Ready to change it before the match. The two halves share one body, health and stamina. Each choice also sets the fighting style of that side. The Mirror copies your pair.

## v1.0.0 combat and controls

All combat decisions use the server clock, 60 simulation ticks per second. Edit server/src/actions.ts for the timing, energy, style and damage parameters. Contact rules live in server/src/impact.ts.

|Action|Online or solo left|Shared left|Shared right or solo right equipment|
|---|---|---|---|
|Charge and release|C|C|N|
|Drop or pick up|X|X|Period|
|Throw weapon|Punch + X|F + X|J + period on shared keyboard, K + period in solo|

- Aim up for an uppercut, aim sideways for a hook, or aim straight for a jab. Charge for up to 0.75 s. Charging increases incoming damage. Timed hits within 600 ms build up to 40% bonus. Repeating the same strike reduces damage even on separate presses. A miss resets the combo. Guard in the first four ticks to cancel a light hand attack for four stamina.
- Kick while jumping, strafing, moving backward or aiming down for a flying kick, side kick, sweep or low kick. A neutral kick goes forward. Double-tap a direction to dodge.
- Guard on the incoming side. The first 150 ms can parry. Hammer and heavy strikes break ordinary guards. Shield bashes can interrupt. The shared pool has 60 stamina and each soul has a protected 20. At 10 or less, or when neither side can afford a basic strike, exhaustion lasts until above 25.
- After a fall, wait for normal recovery or tap recover for a faster rise. Add guard for damage reduction or sideways input for a roll. Both souls recovering together accelerate the rise. Recovery costs 10 with a 1.5 s cooldown.
- In a grip, push or pull with forward or back. Grabbing an arm locks it. Hold grab plus recover on the trapped side to escape. Tap the equipment key after holding a target for 0.2 s to attempt a disarm. Punch while holding to throw. A second grip strengthens the throw. Grips expire after two seconds. Swords, hammers and shields drop physically and anyone with a free fist can pick them up. The two-handed ram stays attached.
- Attack within 11 ticks (183 ms) for coordinated strikes. Alternate successful hits, cover a landed strike or parry with both hands guarding to gain sync. Self hits and opposing movement reduce sync. At 25 sync regeneration increases, at 50 guard costs less and at 75 coordinated damage increases. At 80 both players must activate Finish within 11 ticks. A complete miss refunds 40. Synced attacks still require physical contact.
- Volt recovers from strikes faster but guard costs more. Lynx dodges sooner with lighter hits. Atlas guards cheaply with reduced power. Brim hits harder with slower recovery. Orbit throws harder with lighter strikes. Frost gets two extra parry ticks with slightly weaker attacks and costlier guard.

These are starting parameters for playtesting. The left and right status lines show reserves, loadout and intent. Positions, HP, equipment and sync come from the same server snapshot. No player accounts or database are required.


| Action | Solo | Online | Shared keyboard |
|---|---|---|---|
| Finish | V | Each player presses V | V and / |
| Pause or resume | Escape | Unavailable | Escape |
| Team call | — | Attack, Guard, Recover or Finish in the HUD | — |

In local Training, follow eight on-screen tasks. On touchscreens use the stick and hold a combat button with another finger. Select L or R to change the active hand. Gear drops or picks up a weapon. Hold punch with Gear to throw. Tap the same direction twice to dodge. Rise triggers recovery.

Quick match joins the first available public four-seat lobby. Private rooms still accept a room code. Take an open seat or request a swap and wait for the other player to accept. Everyone must ready up to start. A 30-second reservation protects disconnected players, then a replacement can join by code. Leaving explicitly releases a seat immediately. Teammate calls are private to the other half of the same fighter.

Vs CPU offers Balanced, Tactical, Defensive and Aggressive profiles. The AI reacts to recent attacks and can use nearby gear or crates. It does not plan multi-step paths. Accuracy counts landed melee attacks per committed limb, excluding blocked hits. Damage includes projectile and collision damage and is capped by remaining HP. Graphics presets are in Play → Match settings. The menu preview and match share the dynamically imported 3D renderer.

## Sound

Click or tap to start audio. Open Sound in the menu, lobby or arena to mute or adjust music and effects separately. Settings persist in this browser. The 32-second instrumental loop plays more quietly outside combat. Local pause and hidden tabs suspend audio. RC9 uses distinct clipped, level-matched variations of the existing recordings for normal/heavy hits, weapons, blocks, parries, guard breaks, critical hits, knockouts and the end of a timed match. Critical, parry and knockout callouts appear briefly on screen; no new voice recording is included. Critical hits are confirmed non-blocked direct attacks dealing at least 20 HP, or head hits dealing at least 13 HP. Knockouts follow an HP transition to zero, not the scoreboard result alone.

## RC10 camera and touch controls

The fight camera eases into a closer side-on angle, zooms out to fit separated fighters and portrait screens, and briefly shakes only on confirmed unblocked damage. Reduced-motion preferences disable the shake and dynamic orbit. Existing physical controls remain unchanged. Touch face buttons use shape marks (square left strike, circle right strike, triangle kick, cross grab); the Controls screen explains them, and accessible button names preserve the underlying action.

Solo's new Super meter fills by 20% per confirmed unblocked normal attack. A full meter enables the diamond/V activation; a miss refunds half. Volt, Lynx, Atlas, Brim, Orbit and Frost have distinct attacks and physics outcomes (rush, sweep, slam, uppercut, spin throw and disarm), respectively. The camera zooms on activation and the original contact/damage authority remains server-side, including a short, forward-only cinematic impact arc. Duo retains the two-soul finisher system. No new art or audio assets are needed.

## Weapon stances

The loadout preview shows the selected guard. Each arm follows its equipped weapon. Fists use a staggered boxing guard, swords point up and forward, hammers rest by the shoulder, shields cover the torso and the ram braces across both hands. The stance changes when gear is dropped or picked up. Hold Guard to actively block or parry. A ready pose alone does not spend guard stamina.

## v1.0.4 visual realism pass

- Expanded Training, Vs CPU and other non-Campaign physical fighting areas from 16×16 to 22×22 (Campaign retains tuned encounter boundaries), with matching visible boundaries and a wider, more lateral follow camera.
- Added a lit city environment with textured stone paving, building silhouettes and window bays, plus yard and harbor-inspired variations. Exterior scenery is decorative and does not alter collision rules.
- Replaced the shared robot armor silhouette with six original human-inspired fighter designs, with distinct facial features, hair, outfit colors, clothing and body proportions. Physics remains responsible for each limb's live motion, not a canned animation that could override player input.
- No collision shapes or attack tuning were changed for fighters. Limb roles, character picks and loadouts remain compatible.

## v1.0.5 lightweight avatar pass

- Adopted the user-supplied blocky playground model: a shared box geometry, original 128×128 canvas face and garment textures, and fixed head-mounted wigs. All existing split-limb player controls and the 15-part articulated physics rig remain intact.
- Six palette/face/hair combinations use the same low-poly geometry. Mixed player halves remain visible, and the boss uses a dark armor pattern rather than a separate high-poly mesh.
- Boss mode and the final campaign opponent are 25% larger: their body colliders, joint anchor offsets and visual mesh share the same scale. Normal fighter collision sizes and controls are unchanged.
- A bounded horizontal pelvis-spacing impulse keeps upright opposing fighters from clipping into one another, while limb hits, weapon contacts and grabs still operate.
- Existing match memory and local campaign progress remain unchanged; no database credentials or service needed.

## v1.1.0 release candidate — direct web and portal builds

- Play as a guest without an account; guest campaign stars stay in the browser. When `MONGODB_URI` is configured, register/log in with a username and a password of 12 or more characters. Passwords are salted and hashed with scrypt; opaque revocable session tokens are stored hashed with a seven-day TTL and delivered via an HttpOnly SameSite cookie. Account progress is awarded by the server when a campaign level completes. No email, advertising identifiers or personal names are needed. No credentials belong in Git.
- Accounts use a single persistent MongoDB client and the dedicated `two_souls` database (`users`, `sessions`); unique indexes for login names/session tokens and TTL for sessions. For this initial low-traffic single instance, use a small 10-connection pool; observe actual concurrency before scaling. Database setup failure does not prevent guest play. Login requires same-origin deployment; build client and server together and omit `CLIENT_ORIGIN`. Set `PORTAL_ORIGINS` to the exact verified external game iframe HTTPS origins if a portal is approved.
- Direct deployment: `npm ci && npm run build:client && npm run build:server`, `npm run start:server`. `/health` reports whether account storage is ready. Provide `MONGODB_URI` only via the host's secret environment variable and optional `MONGODB_DB=two_souls`. MongoDB user needs access only to this database. Before enabling login publicly, verify real Atlas signup, login, logout, persisted campaign progress, restart, and error handling. Portal builds should use `VITE_PORTAL_MODE=true` and `VITE_SERVER_URL=https://<approved-server>`; they use guest entry to comply with external portal account policies, no external trackers or ads. Vite asset paths are relative for iframe embedding. Do not publish a portal build until the target hosting origin is explicitly allowed and verified for Socket.IO.
- CrazyGames: start with Basic Launch, no ad code and no revenue promised; Full Launch requires their SDK/QA. Keep controls and matchmaking unchanged. Test an actual submitted iframe, Chrome/Edge and responsive sizes; check resource limits, asset distribution rights, and portal terms. Existing Render services and `main` remain unchanged pending release verification.

Release ownership and asset verification: see `NOTICE.md`.

Developer branding: AZ Souls (independent developer label; no claim of company registration).

## Input compatibility

- Desktop: existing keyboard/mouse mappings are unchanged. Standard browser-mapped gamepads use the left stick for movement, right stick for aim, A/Cross punch, B/Circle kick, X/Square grab, Y/Triangle jump, LB guard, RB recovery, LT charge, RT finish, D-pad down gear. Solo: X/Square strikes the right hand, RT right charge, left/right stick click grab, D-pad up finish, down/right gear. Local shared-keyboard play supports two standard gamepads, one per soul. Start pauses local play. D-pad up/down focus buttons; A/Cross selects focused menu controls.
- Phones/tablets: responsive touch joystick, separate strike buttons and action pad. Landscape recommended; touch releases and pointer cancellations clear input. Same-phone two-human play is best with two external gamepads; solo and online modes support touch. Actual phone/browser and physical controller compatibility still require device QA; browser emulation does not guarantee hardware performance.
