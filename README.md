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
3. Training and Boss use two seats. Duo vs Duo needs four separate browser sessions. Seats fill A left, A right, B left, B right. To test on one computer open fresh tabs directly at the URL. Duplicating an active tab can copy its session token.
4. Match settings apply when the host creates a room. A knockout or ring-out ends the round. At timeout the most health wins. Everyone selects Rematch to restart. A disconnected seat pauses physics and stays reserved for 30 seconds. After that a new player can join by code. Empty rooms expire. A server restart clears all rooms.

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
- server/src/combat.ts handles the basic pursuit bot, impact thresholds, self hits, blocking, cooldowns and scoring. Damage uses pre-step relative speed and contact force integrated over a step. Stronger moving parts get attack priority.
- server/src/index.ts owns rooms, seat validation, input clamping, a 60 Hz fixed step and snapshots. shared/model.ts defines common types and settings. client/src contains the React menus, Zustand state, input, Three scene, effects and interpolation.
- Run `npm test` with ports 3298 and 3299 available. Tests cover limb actions, balance, impact damage, grab and throw, joint stability and a four-client timed match with rematch. The tests launch their own server. Run `npm run build` to type-check and bundle.
- For a manual synchronization check, connect two browsers to Training, operate one side at a time, compare HP and motion, then reload one browser and confirm its original seat returns. In Duo verify that players three and four only drive the second body. Try Maximum Chaos to check self-damage.

This is a local/LAN MVP. Internet play requires hosting the Node process with WebSocket support. Public deployment, load testing, high-latency compensation, anti-abuse controls and Battle Royale are outside this build. The bot is a simple scripted opponent. The camera follows from a fixed arena direction. Audio uses synthesized impact tones. No external art assets.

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

## v0.9.0 combat playtest

This single release combines the six combat milestones. All combat decisions use the server clock, 60 simulation ticks per second. Edit server/src/actions.ts for the timing, energy, style and damage parameters. Contact rules live in server/src/impact.ts.

|Action|Online or solo left|Shared left|Shared right or solo right equipment|
|---|---|---|---|
|Charge and release|C|C|N|
|Drop or pick up|X|X|Period|
|Throw weapon|Punch + X|F + X|J + period on shared keyboard, K + period in solo|

- Aim up for an uppercut, aim sideways for a hook, or aim straight for a jab. Charge for up to 0.75 s. Charging increases incoming damage. Timed hits within 600 ms build up to 40% bonus. Holding the same strike repeatedly reduces its damage.
- Kick while jumping, strafing, moving backward or aiming down for a flying kick, side kick, sweep or low kick. A neutral kick goes forward. Double-tap a direction to dodge.
- Guard on the incoming side. The first 150 ms can parry. Hammer and heavy strikes break ordinary guards. Shield bashes can interrupt. The shared pool has 60 stamina and each soul has a protected 20. Below 10 total you are exhausted until above 25.
- After a fall, wait for normal recovery or tap recover for a faster rise. Add guard for damage reduction or sideways input for a roll. Both souls recovering together accelerate the rise. Recovery costs 10 with a 1.5 s cooldown.
- In a grip, push or pull with forward or back. Grabbing an arm locks it. Hold grab plus recover on the trapped side to escape. Tap the equipment key after holding a target for 0.2 s to attempt a disarm. Punch while holding to throw. A second grip strengthens the throw. Grips expire after two seconds. Swords, hammers and shields drop physically and anyone with a free fist can pick them up. The two-handed ram stays attached.
- Attack together within five ticks for a synchronized strike. Alternate hits, protect a strike with a guard, or recover together for sync. Self hits and conflicting movement reduce sync. At 80 sync a simultaneous strike consumes 80 to finish with extra power. Synced attacks still require physical contact.
- Volt recovers from strikes faster but guard costs more. Lynx dodges sooner with lighter hits. Atlas guards cheaply with reduced power. Brim hits harder with slower recovery. Orbit throws harder with lighter strikes. Frost gets two extra parry ticks with slightly weaker attacks and costlier guard.

These are starting parameters for playtesting. The left and right status lines show reserves, loadout and intent. Positions, HP, equipment and sync come from the same server snapshot. No player accounts or database are required.
