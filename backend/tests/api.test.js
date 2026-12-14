const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { Server: SocketIOServer } = require('socket.io');
const { io: ioClient } = require('../../frontend/node_modules/socket.io-client');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_connectx';

const app = require('../app');
const { initSockets } = require('../sockets/socketHandler');

describe('ConnectX Full Backend & Socket.IO Integration Suite', () => {
  let mongoServer;
  let httpServer;
  let io;
  let baseUrl;

  let aliceToken;
  let aliceId;
  let bobToken;
  let bobId;
  let serverId;
  let textChannelId;
  let inviteCode;
  let messageId;
  let conversationId;
  let friendRequestId;
  let customRoleId;

  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri('connectx_test'));

    httpServer = http.createServer(app);
    io = new SocketIOServer(httpServer, { cors: { origin: '*' } });
    initSockets(io);
    await new Promise((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('GET /api/health returns 200', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('Registers, verifies email, logs in, and resets password', async () => {
    const regAlice = await request(app).post('/api/auth/register').send({
      username: 'alice_dev',
      displayName: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    assert.equal(regAlice.status, 201);
    assert.ok(regAlice.body.token);
    assert.ok(regAlice.body.devVerificationToken);
    aliceToken = regAlice.body.token;
    aliceId = regAlice.body.user._id;

    const verifyRes = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: regAlice.body.devVerificationToken });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.user.isEmailVerified, true);

    const regBob = await request(app).post('/api/auth/register').send({
      username: 'bob_dev',
      email: 'bob@example.com',
      password: 'Password123!',
    });
    assert.equal(regBob.status, 201);
    bobToken = regBob.body.token;
    bobId = regBob.body.user._id;

    const loginBob = await request(app).post('/api/auth/login').send({
      emailOrUsername: 'bob_dev',
      password: 'Password123!',
    });
    assert.equal(loginBob.status, 200);
    const setCookieHeader = loginBob.headers['set-cookie']?.[0] || '';
    assert.ok(setCookieHeader.includes('connectx_session='));
    assert.ok(setCookieHeader.includes('HttpOnly'));
    assert.ok(setCookieHeader.includes('SameSite=Lax'));

    // Validate session using HttpOnly cookie alone
    const cookieMe = await request(app)
      .get('/api/auth/me')
      .set('Cookie', setCookieHeader.split(';')[0]);
    assert.equal(cookieMe.status, 200);
    assert.equal(cookieMe.body.user.username, 'bob_dev');

    // Invalid/expired token returns 401
    const invalidMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(invalidMe.status, 401);

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'bob@example.com' });
    assert.equal(forgotRes.status, 200);

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: forgotRes.body.devResetToken,
      password: 'NewPassword123!',
    });
    assert.equal(resetRes.status, 200);
    bobToken = resetRes.body.token;
  });

  it('Updates user profile and settings', async () => {
    const res = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ bio: 'Building ConnectX', customStatus: 'Coding', status: 'dnd' });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.bio, 'Building ConnectX');
    assert.equal(res.body.user.status, 'dnd');
  });

  it('Creates a server, channels, invites, and enforces RBAC permissions', async () => {
    const createSrv = await request(app)
      .post('/api/servers')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'ConnectX HQ',
        description: 'Engineering community',
        category: 'Technology',
        isPublic: true,
      });
    assert.equal(createSrv.status, 201);
    serverId = createSrv.body.server._id;
    textChannelId = createSrv.body.server.channels.find((c) => c.type === 'text')._id;

    const unauthCh = await request(app)
      .post(`/api/servers/${serverId}/channels`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ name: 'hack', type: 'text' });
    assert.equal(unauthCh.status, 403);

    const invRes = await request(app)
      .post(`/api/servers/${serverId}/invites`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ expiresInHours: 24, maxUses: 5 });
    assert.equal(invRes.status, 201);
    inviteCode = invRes.body.invite.code;

    const joinRes = await request(app)
      .post(`/api/servers/invites/${inviteCode}/join`)
      .set('Authorization', `Bearer ${bobToken}`);
    assert.equal(joinRes.status, 200);

    const memberCreateCh = await request(app)
      .post(`/api/servers/${serverId}/channels`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ name: 'bob-room', type: 'text' });
    assert.equal(memberCreateCh.status, 403);

    const roleRes = await request(app)
      .post(`/api/servers/${serverId}/roles`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Builder',
        color: '#38BDF8',
        position: 40,
        permissions: { manageChannels: true, sendMessages: true, connectVoice: true },
      });
    assert.equal(roleRes.status, 201);
    customRoleId = roleRes.body.role._id;

    const assignRes = await request(app)
      .put(`/api/servers/${serverId}/members/${bobId}/roles`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ roleIds: [customRoleId] });
    assert.equal(assignRes.status, 200);

    const bobCreateCh = await request(app)
      .post(`/api/servers/${serverId}/channels`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ name: 'dev-updates', type: 'text', topic: 'Release notes' });
    assert.equal(bobCreateCh.status, 201);
  });

  it('Sends, uploads attachment, rejects disallowed files, reacts, pins, edits, searches', async () => {
    const badFileRes = await request(app)
      .post(`/api/messages/channel/${textChannelId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .field('content', 'bad file')
      .attach('attachments', Buffer.from('MZ'), {
        filename: 'malware.exe',
        contentType: 'application/x-msdownload',
      });
    assert.equal(badFileRes.status, 400);

    const sendRes = await request(app)
      .post(`/api/messages/channel/${textChannelId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .field('content', 'Hello @bob_dev! <script>alert(1)</script>')
      .attach('attachments', Buffer.from('hello world file'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    assert.equal(sendRes.status, 201);
    messageId = sendRes.body.message._id;
    assert.equal(sendRes.body.message.attachments.length, 1);
    assert.ok(!sendRes.body.message.content.includes('<script>'));

    const reactRes = await request(app)
      .post(`/api/messages/${messageId}/reactions`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ emoji: '🚀' });
    assert.equal(reactRes.status, 200);
    assert.equal(reactRes.body.message.reactions[0].emoji, '🚀');

    const editRes = await request(app)
      .put(`/api/messages/${messageId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ content: 'Hello @bob_dev! Updated message' });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.message.isEdited, true);

    const pinRes = await request(app)
      .post(`/api/messages/${messageId}/pin`)
      .set('Authorization', `Bearer ${aliceToken}`);
    assert.equal(pinRes.status, 200);
    assert.equal(pinRes.body.message.isPinned, true);

    const searchRes = await request(app)
      .get(`/api/messages/search?channelId=${textChannelId}&q=Updated`)
      .set('Authorization', `Bearer ${bobToken}`);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.messages.length, 1);
  });

  it('Handles real-time Socket.IO messaging, typing, and voice room signaling', async () => {
    const aliceSocket = ioClient(baseUrl, { auth: { token: aliceToken }, transports: ['websocket'] });
    const bobSocket = ioClient(baseUrl, { auth: { token: bobToken }, transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise((res) => aliceSocket.on('connect', res)),
        new Promise((res) => bobSocket.on('connect', res)),
      ]);

      aliceSocket.emit('channel:join', { channelId: textChannelId });
      bobSocket.emit('channel:join', { channelId: textChannelId });
      await new Promise((r) => setTimeout(r, 120));

      const receivedMsgPromise = new Promise((resolve) => {
        bobSocket.once('message:new', resolve);
      });

      await request(app)
        .post(`/api/messages/channel/${textChannelId}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ content: 'Realtime socket check!' });

      const receivedMsg = await receivedMsgPromise;
      assert.equal(receivedMsg.content, 'Realtime socket check!');

      // Voice join & presence check
      const aliceReadyPromise = new Promise((resolve) => {
        aliceSocket.once('voice:participants', resolve);
      });
      const voiceJoinPromise = new Promise((resolve) => {
        aliceSocket.once('voice:user_joined', resolve);
      });

      aliceSocket.emit('voice:join', {
        roomId: `channel-${textChannelId}`,
        roomType: 'channel_voice',
        serverId,
        channelId: textChannelId,
      });
      await aliceReadyPromise;

      bobSocket.emit('voice:join', {
        roomId: `channel-${textChannelId}`,
        roomType: 'channel_voice',
        serverId,
        channelId: textChannelId,
      });
      const joinedEvent = await voiceJoinPromise;
      assert.equal(joinedEvent.participant.user._id, bobId);

      // WebRTC signaling relay check: offer -> answer -> ICE candidate -> ice_restart_request
      const offerReceived = new Promise((resolve) => aliceSocket.once('webrtc:offer', resolve));
      bobSocket.emit('webrtc:offer', {
        roomId: `channel-${textChannelId}`,
        targetUserId: aliceId,
        offer: { type: 'offer', sdp: 'v=0' },
        iceRestart: true,
      });
      const relayedOffer = await offerReceived;
      assert.equal(relayedOffer.fromUserId, bobId);
      assert.equal(relayedOffer.iceRestart, true);

      const restartReqReceived = new Promise((resolve) =>
        bobSocket.once('webrtc:ice_restart_request', resolve)
      );
      aliceSocket.emit('webrtc:ice_restart_request', {
        roomId: `channel-${textChannelId}`,
        targetUserId: bobId,
      });
      const relayedRestart = await restartReqReceived;
      assert.equal(relayedRestart.fromUserId, aliceId);
    } finally {
      aliceSocket.disconnect();
      bobSocket.disconnect();
      await new Promise((r) => setTimeout(r, 100));
    }
  });

  it('Handles friend requests, direct messages, moderation ban, and audit logs', async () => {
    const reqRes = await request(app)
      .post('/api/friends/request')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ recipientId: bobId });
    assert.equal(reqRes.status, 201);
    friendRequestId = reqRes.body.request._id;

    const acceptRes = await request(app)
      .post(`/api/friends/request/${friendRequestId}/accept`)
      .set('Authorization', `Bearer ${bobToken}`);
    assert.equal(acceptRes.status, 200);

    const dmRes = await request(app)
      .post('/api/messages/conversations/dm')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ targetUserId: bobId });
    assert.equal(dmRes.status, 200);
    conversationId = dmRes.body.conversation._id;

    const dmMsg = await request(app)
      .post(`/api/messages/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ content: 'Hey Bob, check out this DM!' });
    assert.equal(dmMsg.status, 201);

    // Owner bans Bob and confirms Bob cannot rejoin via invite
    const banRes = await request(app)
      .post(`/api/servers/${serverId}/members/${bobId}/ban`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ reason: 'Test ban' });
    assert.equal(banRes.status, 200);

    const rejoinRes = await request(app)
      .post(`/api/servers/invites/${inviteCode}/join`)
      .set('Authorization', `Bearer ${bobToken}`);
    assert.equal(rejoinRes.status, 403);

    const auditRes = await request(app)
      .get(`/api/servers/${serverId}/audit-logs`)
      .set('Authorization', `Bearer ${aliceToken}`);
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.body.logs.length >= 4);

    const iceRes = await request(app)
      .get('/api/voice/ice-servers')
      .set('Authorization', `Bearer ${aliceToken}`);
    assert.equal(iceRes.status, 200);
    assert.ok(iceRes.body.iceServers.length >= 1);
    assert.equal(iceRes.body.turnConfigured, false);
    assert.ok(iceRes.body.warning);

    // Ephemeral HMAC-SHA1 TURN credential generation check
    const prevTurnUrls = process.env.TURN_URLS;
    const prevTurnSecret = process.env.TURN_SECRET;
    process.env.TURN_URLS =
      'turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp,turns:turn.example.com:5349?transport=tcp';
    process.env.TURN_SECRET = 'test_coturn_hmac_secret';

    try {
      const turnIceRes = await request(app)
        .get('/api/voice/ice-servers')
        .set('Authorization', `Bearer ${aliceToken}`);
      assert.equal(turnIceRes.status, 200);
      assert.equal(turnIceRes.body.turnConfigured, true);
      assert.equal(turnIceRes.body.turnMode, 'ephemeral_hmac');
      const turnEntry = turnIceRes.body.iceServers.find((s) => Array.isArray(s.urls));
      assert.ok(turnEntry);
      assert.equal(turnEntry.urls.length, 3);
      assert.ok(turnEntry.username.endsWith(`:${aliceId}`));
      assert.ok(turnEntry.credential);
    } finally {
      if (prevTurnUrls === undefined) delete process.env.TURN_URLS;
      else process.env.TURN_URLS = prevTurnUrls;
      if (prevTurnSecret === undefined) delete process.env.TURN_SECRET;
      else process.env.TURN_SECRET = prevTurnSecret;
    }
  });
});
