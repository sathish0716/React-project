# ConnectX — Full-Stack Real-Time Communication Platform

ConnectX is a full-stack, Discord-inspired real-time communication web application built with **React 19 + Vite + Bootstrap 5**, **Node.js + Express.js**, **Socket.IO**, **MongoDB + Mongoose**, and **WebRTC**.

---

## Key Features

- **Authentication & Account Security**: Registration, login, logout, JWT authentication, bcrypt password hashing, email verification, forgot/reset password, profile & avatar upload, online/idle/DND/offline presence, and last-seen tracking.
- **Servers & Channels**: Create/edit/delete servers, custom server icons, public server discovery & categories, expiring/max-use invitation links, ownership transfer, and text/voice/video channels (public or role-restricted private channels).
- **Real-Time Messaging**: Socket.IO instant messaging for server text channels, 1:1 direct messages, and group chats; typing indicators, delivery & read receipts, replies, edits, deletes, pinning, emoji reactions, `@username` mentions, file/image attachments, message search, pagination, and unread counters.
- **Friends & Safety**: User search, friend requests (send/accept/decline/cancel), online friends list, friend removal, and user blocking/unblocking.
- **Voice, Video & Screen Sharing (WebRTC)**: Multi-peer WebRTC voice rooms, video channels, 1:1 incoming/outgoing voice & video calls, mute/deafen, camera toggle, screen sharing, and STUN/TURN configuration.
- **Roles, Permissions & Administration**: Backend-enforced RBAC (`Owner`, `Administrator`, `Moderator`, `Member`, plus custom roles), granular permissions matrix, kick/ban/unban moderation, and server audit logs.
- **Notifications & Settings**: Persistent + real-time notification center, customizable privacy/notification/appearance preferences (Obsidian Dark, Midnight AMOLED, Daylight themes, compact mode, font scaling).

---

## Project Structure

```text
backend/
  config/          # MongoDB, Cloudinary, and Nodemailer config
  controllers/     # Auth, User, Server, Channel, Message, Friend, Notification, Voice
  middleware/      # JWT auth, RBAC authorization, rate limiting, Multer upload, validation, errors
  models/          # Mongoose schemas (User, Server, Channel, Conversation, Message, FriendRequest,
                   #   Friendship, Invitation, Notification, Role, VoiceSession, BlockedUser, AuditLog)
  routes/          # Express REST API routers
  services/        # Storage (Cloudinary + local fallback), Notifications, Audit logs
  sockets/         # Socket.IO auth, rooms, typing, presence, WebRTC & call signaling
  tests/           # Node integration tests (Supertest + Socket.IO + MongoMemoryServer)
  uploads/         # Local fallback storage when Cloudinary is unconfigured
  app.js           # Express app setup
  server.js        # HTTP + Socket.IO entrypoint
  .env.example

frontend/
  public/          # ConnectX SVG favicon
  src/
    components/    # Avatar, BrandLogo, ChannelList, ChatWindow, CreateServerModal, FriendList,
                   #   IncomingCallModal, Loader, MemberListSidebar, MessageBubble, Modal,
                   #   NotificationPanel, ServerList, Settings, Sidebar, UserProfile, VoicePanel, VideoCall
    context/       # AuthContext, AppContext, ToastContext
    hooks/         # useServerData
    layouts/       # AppLayout
    pages/         # All 16+ application pages
    services/      # Axios instance with JWT interceptor
    sockets/       # Socket.IO client singleton
    styles/        # theme.css (Obsidian Dark, Midnight, Light themes + responsive layout)
    utils/         # Formatters & helpers
    App.jsx
    main.jsx
  .env.example
```

---

## Dependencies

### Backend (`backend/package.json`)
`express`, `socket.io`, `mongoose`, `jsonwebtoken`, `bcryptjs`, `dotenv`, `cors`, `helmet`, `express-rate-limit`, `express-validator`, `multer`, `cloudinary`, `nodemailer`, `morgan`, `sanitize-html` (plus `mongodb-memory-server` and `supertest` for testing).

### Frontend (`frontend/package.json`)
`react`, `react-dom`, `react-router-dom`, `bootstrap`, `axios`, `socket.io-client`, `lucide-react`, `vite`, `@vitejs/plugin-react`.

---

## Installation & Setup

### 1. Database Setup (MongoDB)
- **Option A (Local MongoDB):** Install MongoDB Community Server and ensure `mongod` is listening on `mongodb://127.0.0.1:27017/connectx`.
- **Option B (MongoDB Atlas):** Create a free M0 cluster on MongoDB Atlas and copy your `mongodb+srv://...` connection string into `MONGO_URI`.
- **Option C (Local Dev In-Memory Fallback):** Set `ENABLE_IN_MEMORY_DB=true` in `backend/.env` if you want to run locally without installing MongoDB (data resets on restart).

### 2. Configure Environment Variables
Copy the example files and fill in your credentials:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

#### `backend/.env.example`
```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
MONGO_URI=mongodb://127.0.0.1:27017/connectx
ENABLE_IN_MEMORY_DB=false
JWT_SECRET=replace_with_a_long_random_jwt_secret
JWT_EXPIRES_IN=7d

SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_smtp_username
SMTP_PASS=your_smtp_password
EMAIL_FROM=ConnectX <no-reply@connectx.example.com>

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

MAX_FILE_SIZE_MB=10
STUN_URLS=stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302
TURN_URL=
TURN_USERNAME=
TURN_CREDENTIAL=
```

> **Storage & Email Notes:**
> - If `CLOUDINARY_*` variables are left blank, uploaded files and avatars are securely stored in `backend/uploads/` and served at `/uploads/...`.
> - If `SMTP_*` variables are left unconfigured, Nodemailer uses a JSON dev transport and non-production API responses include `devVerificationToken` / `devResetToken` for testing.

### 3. Install Dependencies & Run

```bash
# Terminal 1 — Backend
cd backend
npm install
npm run dev

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### 4. Run Automated Tests

```bash
cd backend
npm test
```

---

## Configuring a Coturn TURN Server for Cross-Network WebRTC Calls

STUN discovers public IP/port mappings on cone NATs, while a **TURN relay server** is required for reliable audio/video across **mobile data (carrier-grade NAT), symmetric NATs, and strict corporate firewalls**.

1. **Deploy `coturn` on a Public VPS (Ubuntu/Debian):**
   ```bash
   sudo apt update && sudo apt install -y coturn
   # Copy turn/turnserver.conf.example to /etc/turnserver.conf and fill in your VPS IP, domain, TLS certs, and static-auth-secret
   sudo systemctl enable --now coturn
   ```
2. **Open Required Firewall Ports on the VPS:**
   - `3478/udp` and `3478/tcp` (STUN / TURN over UDP & TCP)
   - `5349/tcp` (TURNS over TLS)
   - `49152–65535/udp` (TURN media relay range)
3. **Configure Temporary HMAC-SHA1 TURN Credentials in `backend/.env`:**
   ```env
   STUN_URLS=stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302
   TURN_URLS=turn:turn.yourdomain.com:3478?transport=udp,turn:turn.yourdomain.com:3478?transport=tcp,turns:turn.yourdomain.com:5349?transport=tcp
   TURN_SECRET=same_secret_as_coturn_static_auth_secret
   TURN_TTL_SECONDS=3600
   ```
   The backend generates short-lived HMAC-SHA1 TURN credentials per authenticated user on `GET /api/voice/ice-servers`, keeping permanent secrets off the frontend. If no TURN server is configured, `/api/voice/ice-servers` reports `turnConfigured: false` and displays a warning in the room UI.

---

## REST API Documentation

All endpoints are prefixed with `/api`. Protected routes require header `Authorization: Bearer <token>`.

### Authentication (`/api/auth`)
- `POST /register` — Register user (`username`, `email`, `password`, `displayName`)
- `POST /login` — Authenticate (`emailOrUsername`, `password`)
- `POST /logout` — Set status offline (Auth)
- `GET /me` — Current user profile & settings (Auth)
- `POST /verify-email` | `GET /verify-email/:token` — Verify email address
- `POST /resend-verification` — Resend verification token (Auth)
- `POST /forgot-password` — Request password reset email
- `POST /reset-password` — Reset password with token
- `PUT /change-password` — Change current password (Auth)

### Users (`/api/users`)
- `GET /search?q=...` — Search users
- `GET /recent` — Recently active users
- `GET /:userId` — View user profile & relationship status
- `PUT /profile` — Update username, displayName, email, bio, status, customStatus, bannerColor
- `PUT /avatar` — Upload profile picture (`multipart/form-data`, field `avatar`)
- `PUT /settings` — Update privacy, notification, and appearance settings

### Servers, Invites, Roles & Admin (`/api/servers`)
- `GET /` — List joined servers
- `GET /discover?q=...&category=...` — Browse public servers
- `POST /` — Create server (auto-creates default roles & starter channels)
- `GET /:serverId` — Server details, channels, roles, members, permissions
- `PUT /:serverId` — Update server metadata (`manageServer`)
- `PUT /:serverId/icon` — Upload server icon (`manageServer`)
- `DELETE /:serverId` — Delete server (Owner only)
- `POST /:serverId/join` — Join a public server
- `POST /:serverId/leave` — Leave server
- `POST /:serverId/transfer-ownership` — Transfer ownership (Owner only)
- `POST /:serverId/invites` — Create invite (`expiresInHours`, `maxUses`)
- `GET /:serverId/invites` — List active invites
- `DELETE /:serverId/invites/:inviteId` — Revoke invite
- `GET /invites/:code/preview` — Preview invite server info
- `POST /invites/:code/join` — Join server using invite code
- `POST /:serverId/members/:userId/kick` — Kick member (`kickMembers`)
- `POST /:serverId/members/:userId/ban` — Ban member (`banMembers`)
- `DELETE /:serverId/bans/:userId` — Unban member (`banMembers`)
- `GET/POST /:serverId/roles` & `PUT/DELETE /:serverId/roles/:roleId` — Role management (`manageRoles`)
- `PUT /:serverId/members/:userId/roles` — Assign roles to member (`manageRoles`)
- `GET /:serverId/audit-logs` — Paginated audit log (`viewAuditLog`)
- `GET /:serverId/voice-sessions` — Active voice/video room participants

### Channels (`/api/channels`)
- `POST /api/servers/:serverId/channels` — Create `text`, `voice`, or `video` channel (`manageChannels`)
- `GET /:channelId` — Channel details, pinned messages, active voice session
- `PUT /:channelId` — Edit channel name/topic/privacy (`manageChannels`)
- `DELETE /:channelId` — Delete channel (`manageChannels`)

### Messaging & Direct Conversations (`/api/messages`)
- `GET /conversations` — List 1:1 & group DMs
- `POST /conversations/dm` — Create/fetch 1:1 DM (`targetUserId`)
- `POST /conversations/group` — Create group DM (`name`, `participantIds`)
- `GET /conversations/:conversationId` — Paginated DM history (`?before=...&limit=30`)
- `POST /conversations/:conversationId` — Send DM/Group message (`attachments` up to 5 files)
- `POST /conversations/:conversationId/read` — Mark conversation read & send read receipt
- `GET /channel/:channelId` — Paginated channel messages
- `POST /channel/:channelId` — Send channel message (`attachments` up to 5 files)
- `PUT /:messageId` — Edit own message
- `DELETE /:messageId` — Delete own or moderated message
- `POST /:messageId/pin` — Toggle pin
- `POST /:messageId/reactions` — Toggle emoji reaction
- `GET /search?q=...` — Search messages by `channelId`, `serverId`, or `conversationId`

### Friends & Notifications & Voice
- `GET /api/friends` — Friends, incoming/outgoing requests, blocked users
- `POST /api/friends/request` — Send request (`recipientId` or `username`)
- `POST /api/friends/request/:requestId/accept|reject|cancel`
- `DELETE /api/friends/:userId` — Remove friend
- `POST / DELETE /api/friends/:userId/block` — Block / unblock user
- `GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all`, `DELETE /api/notifications/:id`
- `GET /api/voice/ice-servers` — STUN/TURN ICE server configuration

---

## Socket.IO Events

Authenticate with `io(url, { auth: { token } })`.

- **Presence & Rooms:** `server:join`, `channel:join`, `channel:leave`, `conversation:join`, `conversation:leave`, `user:status_changed`
- **Chat & Typing:** `typing:start`, `typing:stop`, `message:new`, `message:updated`, `message:deleted`, `message:read`, `conversation:updated`
- **Server Updates:** `server:updated`, `server:deleted`, `server:channel_created`, `server:channel_updated`, `server:channel_deleted`, `server:member_joined`, `server:member_left`, `server:kicked`, `server:banned`, `server:voice_updated`
- **Notifications:** `notification:new`
- **WebRTC & Calls:** `voice:join`, `voice:leave`, `voice:state`, `voice:participants`, `voice:user_joined`, `voice:user_left`, `voice:state_changed`, `webrtc:offer`, `webrtc:answer`, `webrtc:ice_candidate`, `call:initiate`, `call:accept`, `call:reject`, `call:end`, `call:incoming`, `call:accepted`, `call:rejected`, `call:ended`

---

## Deployment (Vercel + Persistent Node Backend + MongoDB Atlas)

Because ConnectX uses persistent **Socket.IO WebSocket connections** and **WebRTC signaling**, Vercel serverless functions cannot host the Socket.IO server directly. Deploy the **frontend on Vercel** and the **backend on Render, Railway, or Fly.io**:

1. **Database (MongoDB Atlas):**
   - Create a free M0 cluster on MongoDB Atlas and copy your `mongodb+srv://...` connection string.
2. **Backend (Render / Railway / Docker):**
   - Use the included `render.yaml` Blueprint (or `backend/Dockerfile`).
   - Set environment variables: `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL=https://your-app.vercel.app`, plus optional `CLOUDINARY_*`, `SMTP_*`, and `TURN_*`.
3. **Frontend (Vercel):**
   - Import the repository in Vercel with **Root Directory** set to `frontend` (`frontend/vercel.json` handles Vite build and SPA rewrites).
   - Set Vercel Environment Variables:
     - `VITE_API_URL=https://your-backend-url.onrender.com/api`
     - `VITE_SOCKET_URL=https://your-backend-url.onrender.com`
   - Or deploy from CLI:
     ```bash
     cd frontend
     npx vercel --prod
     ```
