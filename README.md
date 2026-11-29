# MeetLite

A video meeting app inspired by Zoom and Google Meet, built with the MERN stack, Socket.IO and the browser's native WebRTC API. The WebRTC code is written from scratch, with no starter file and no WebRTC wrapper library.

## Features

- **Authentication:** register, log in, log out, bcrypt password hashing, JWT access and rotating refresh tokens, protected routes.
- **Roles:** host, participant, admin, enforced on the server.
- **Meetings:** instant and scheduled, `crypto`-generated codes, validation, details, history, edit (API), cancel, end.
- **Calls:** multi-party audio and video, mute, camera on/off, permission errors, reconnection.
- **In the room:** saved live chat, participant count, raise hand, host mute / mute all / remove / end.
- **Attendance:** per-visit join and leave times, duration, aggregation reports, CSV export.
- **Admin:** statistics, user search, roles, activate/deactivate, delete, meeting management.

## Architecture

```
 Browser A (React)  <======= audio/video: WebRTC, peer-to-peer =======>  Browser B (React)
        |  \                                                                 /  |
        |   \---------- Socket.IO: signaling, chat, host controls ----------/   |
        |                                    |                                  |
        +------ REST (fetch + JWT) --> Express + Socket.IO server <-------------+
                                             |
                                       MongoDB Atlas
```

Media does not pass through the Node server. It goes directly between browsers, or through a TURN relay if you configure one.

### Folder structure

```
meetlite/
├── backend/
│   ├── config/        env.js, db.js
│   ├── models/        User, Meeting, Message, Attendance
│   ├── controllers/   auth, user, meeting, attendance, admin, config
│   ├── routes/        one router per resource + index.js
│   ├── middleware/    auth (JWT + RBAC), rateLimit, errorHandler
│   ├── sockets/       index.js (setup), services.js (database), roomHandlers.js (rules) + tests
│   ├── utils/         tokens, meeting codes, validation, attendance and meeting services, createAdmin
│   ├── server.js
│   ├── .env.example   copy to .env
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/  layout, cards, UI parts, meeting/ (VideoTile, ControlBar, Chat, People)
│   │   ├── pages/       the 10 required pages + NotFound
│   │   ├── context/     AuthContext, ToastContext
│   │   ├── services/    api.js, socket.js, webrtc/ (LocalMedia, PeerManager, MeetingSession)
│   │   ├── hooks/       useAsync, useLocalMedia, useMeetingRoom
│   │   ├── utils/       format, validators
│   │   ├── App.jsx, main.jsx, styles.css
│   ├── index.html, vite.config.js, package.json, .env.example
├── postman/MeetLite.postman_collection.json
└── .gitignore
```

## Setup

**Requirements:** Node.js 20 or newer, a MongoDB Atlas cluster, and a current Chrome, Edge, Firefox or Safari.

### 1. MongoDB Atlas
Create a free cluster, add a database user, allow your IP address under Network Access, and copy the Node.js connection string. Add `/meetlite` as the database name.

### 2. Backend
```bash
cd backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
```
Fill in `.env`: `MONGODB_URI`, two different JWT secrets and `ADMIN_PASSWORD`. Generate each secret with:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Then:
```bash
npm run create-admin
npm run dev               # http://localhost:5000
```

### 3. Frontend (second terminal)
```bash
cd frontend
npm install
npm run dev               # http://localhost:5173
```
The Vite server proxies `/api` and `/socket.io` to port 5000. A frontend `.env` is only needed if your backend uses another address.

`.env` files are listed in `.gitignore`. Never commit them. Commit the `package-lock.json` files created by `npm install`.

## Testing a call

### On one computer
All tabs in one browser profile share the login cookie, so use **separate sessions**: for example a normal window (host), a private window (participant 1) and a different browser (participant 2).

1. Register a **Host** account and choose **Instant meeting**, then **Join now**.
2. In another session, register a **Participant**, open **Join**, enter the code and join.
3. Check video in both directions. Use headphones to avoid echo.

Some computers let only one browser use the physical camera at a time. If so, use two devices.

### On two devices
Browsers allow camera access only on `https://` or `http://localhost`, so opening `http://192.168.x.x:5173` on a phone will **not** work. Use an HTTPS tunnel to the frontend port while both servers are running, for example with Cloudflare's `cloudflared`:
```bash
cloudflared tunnel --url http://localhost:5173
```
Open the printed `https://….trycloudflare.com` address on both devices. ngrok also works (`ngrok http 5173`). For another tunnel domain, add it to `allowedHosts` in `vite.config.js`. A tunnel makes your development app public while it runs, so stop it afterwards.

### STUN and TURN
STUN is enough on many home networks. Some mobile, college and office networks block direct connections, and then chat works but video shows "Connection failed". Fix this with a TURN server (your own coturn, or a hosted provider) by setting `TURN_URLS`, `TURN_USERNAME` and `TURN_CREDENTIAL`. Every signed-in user receives these credentials; a production app should issue short-lived ones.

## How the WebRTC part works

Files: `frontend/src/services/webrtc/` and `backend/sockets/roomHandlers.js`.

1. `LocalMedia` calls `getUserMedia()`. If both devices are refused it tries each one, shows a message, and still allows joining to watch and listen.
2. The browser emits `room:join`. The server replies with the people already there and sends them `room:peer-joined`.
3. For **each** other person, `PeerManager` creates one `RTCPeerConnection`.
4. The **newcomer** adds an audio and a video transceiver and sends an SDP **offer**. Existing members only **answer**. This fixed rule prevents both sides offering at once.
5. Both sides send **ICE candidates** through the `signal` event. Candidates that arrive early are queued.
6. `ontrack` provides the remote stream for that person's video tile.
7. Turning the camera on or off uses `replaceTrack()`, so no renegotiation is needed. Camera off also stops the device.
8. If a connection fails, or stays disconnected for 5 seconds, the offering side performs an **ICE restart** (up to 3 times). A Retry button appears if it still fails.
9. If the signaling connection drops, the app reconnects, rejoins and rebuilds its peer connections. This causes a short video interruption.
10. Leaving, ending, removal or navigating away stops every track and closes every peer connection.

### Scaling limit
This is a **mesh**: with N people, each browser sends N−1 copies of its media and receives N−1 streams. With 6 people there are 15 connections and each person uploads 5 copies. It suits small meetings (about 4–6; the app caps rooms at 8, which may be too many on weak devices or networks). **Larger or production meetings need an SFU** such as [mediasoup](https://mediasoup.org) or [LiveKit](https://livekit.io), where each browser uploads once and the server forwards it.

## Socket.IO events

The handshake requires `auth.token` (an access token). Each meeting uses its own Socket.IO room.

| Client → server | Purpose | Server → client | Purpose |
|---|---|---|---|
| `room:join`, `room:leave` | enter or leave | `room:peer-joined`, `room:peer-left` | membership |
| `signal` | offer, answer, candidate, restart request | `signal` | relayed within the same room only |
| `chat:send` | send a message | `chat:message` | new saved message |
| `media:state`, `hand:set` | mic, camera, hand | `room:peer-updated` | state change |
| `host:mute`, `host:mute-all`, `host:lower-hand` | host only | `host:mute` | please mute |
| `host:remove`, `host:end` | host only | `room:removed`, `room:ended` | leave the room |
| | | `room:replaced`, `account:disabled` | session closed |

The participant count is the live member list, kept current by these events.

## REST API

Base URL `/api`. Send `Authorization: Bearer <accessToken>` except where marked public.

| Method and path | Access | Purpose |
|---|---|---|
| GET `/health` | public | server check |
| POST `/auth/register`, `/auth/login` | public | create account, sign in |
| POST `/auth/refresh`, `/auth/logout` | refresh cookie | rotate tokens, sign out |
| GET `/auth/me` | signed in | current user |
| GET, PATCH `/users/me` | signed in | profile |
| PATCH `/users/me/password` | signed in | change password |
| GET `/config/ice-servers` | signed in | STUN/TURN settings |
| GET `/meetings` | signed in | my history (`status`, `page`, `limit`) |
| POST `/meetings` | host | create |
| GET `/meetings/:code` | signed in | validate code, details |
| PATCH `/meetings/:code`, `/:code/start` | meeting's host | edit upcoming, start |
| PATCH `/meetings/:code/end` | meeting's host, admin | end |
| DELETE `/meetings/:code` | meeting's host, admin | cancel upcoming |
| POST `/meetings/:code/join`, `/leave` | signed in | join, leave (API clients) |
| GET `/meetings/:code/messages` | attendee, host, admin | latest 200 messages |
| GET `/attendance`, `/attendance/:code` | meeting's host, admin | overview, report |
| GET `/admin/stats`, `/admin/users`, `/admin/meetings` | admin | view |
| PATCH, DELETE `/admin/users/:id` | admin | manage user |
| PATCH `/admin/meetings/:code/end`, DELETE `/admin/meetings/:code` | admin | manage meeting |

The web app records attendance from real room presence over Socket.IO. The REST join and leave endpoints perform the same attendance operations for API testing; a REST-only visit stays open until you call leave, the meeting ends, or the server restarts.

## Database design

- `Meeting.host`, `Message.meeting`/`sender`, `Attendance.meeting`/`user` are ObjectId references.
- **Indexes:** unique email; unique meeting code; `{host, createdAt}`; `{meeting, createdAt}`; and a partial unique index allowing one open attendance visit per user per meeting.
- **Aggregations:** `controllers/attendanceController.js` uses `$lookup`, `$group`, `$addToSet` and `$facet` for participant counts and durations. Admin statistics and history counts use aggregation too. MongoDB 4.2 or newer is required.
- **Attendance fields:** participant name, meeting ID (`meetingCode`), join time, leave time, duration in minutes. Rejoining adds a visit, and totals add the visits. A heartbeat every 30 seconds limits over-counting after a server crash.

## Testing

### Automated (backend)
```bash
cd backend && npm test
```
Covers meeting codes and the room rules (signal isolation, host-only controls, capacity, removal, duplicate tabs, chat limits). Uses Node's built-in test runner; no database needed.

### Postman
Import `postman/MeetLite.postman_collection.json`, set `adminEmail` and `adminPassword` in the collection variables to match `backend/.env`, then run the folders in order. Tokens and codes are saved automatically. Registration and login are rate limited (20 attempts per email and IP in 15 minutes).

### Manual checklist
| Test | Expected |
|---|---|
| Two separate sessions join | both see and hear each other |
| Third person joins | everyone sees two other tiles |
| Deny camera permission | message shown; can still join; **Try again** works after allowing |
| Mute, stop video | others see the change |
| Chat, then a late join | late joiner sees earlier messages |
| Raise hand | highlighted tile; moves up the People list |
| Host mutes / removes | participant muted / removed and cannot rejoin |
| Turn Wi-Fi off briefly | "Reconnecting", then the call returns |
| Leave | camera light goes off |
| Host ends meeting | everyone sees "The meeting has ended" |
| Open report | participants, times, durations, CSV |
| Admin deactivates a user | that user is disconnected and cannot log in |

## Verification status of this build

| Area | Status |
|---|---|
| React app + `LocalMedia`, `PeerManager`, `MeetingSession` + `roomHandlers.js` | Run in headless Chrome with fake camera and microphone in isolated browser sessions on one machine. 19 scenarios passed, including audio/video packets flowing among 3 users, permission denial and retry, signaling reconnect, ICE restart, track release and host controls. |
| `npm test` | Passed. |
| Backend JavaScript | Syntax checked; local imports and exports resolve. |
| Express REST API, Mongoose models and aggregations, JWT/bcrypt, real Socket.IO, React Router, Vite | **Not yet run.** These packages and MongoDB were unavailable in the build environment, so the browser test used temporary stand-ins for React Router, Socket.IO and the REST/database layer. |
| Postman collection | Generated; **not yet run.** |
| Real cameras, separate devices, different networks | **Not yet tested.** |

Complete setup, run the Postman collection and go through the manual checklist before your demonstration.

## Security notes and limitations

- The access token is kept in memory. The refresh token is an `httpOnly`, `SameSite=Lax` cookie, stored on the server only as a hash, and rotated on each use.
- Anyone may register as host or participant, as the project requires. Admins are created only by `npm run create-admin`.
- Anyone signed in who has a meeting code can join a live meeting. There is no waiting room.
- **Host mute is cooperative:** media is peer-to-peer, so the participant's app performs the mute, and they can unmute again. A modified client could ignore it. Removal is enforced for honest clients by closing connections on both sides; hard enforcement against modified clients needs an SFU.
- Removal blocks that account, not a person who creates another account.
- Room membership and rate limits are held in memory, so run **one** backend instance. Scaling out needs shared state (for example Redis).
- Deleting a user also deletes meetings they hosted, with their chat and attendance. Their records in other meetings remain.
- For production: use HTTPS, set `NODE_ENV=production` (secure cookie), serve `frontend/dist` (`npm run build`) from a web server that proxies `/api` and `/socket.io` to the backend on the same origin, and set `CLIENT_URL`. The server trusts one reverse proxy.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Missing environment variables" | create and fill `backend/.env` |
| MongoDB connection timeout | check Atlas Network Access, username and password (URL-encode special characters) |
| "Is the backend running?" | start the backend; check port 5000 |
| Logged in as the wrong user | tabs share cookies; use separate sessions |
| Camera unavailable | use localhost or HTTPS; check browser and OS permissions; close other camera apps |
| Chat works, video fails | configure TURN |
| No remote sound | press "Tap to play audio" if shown; check output device |
