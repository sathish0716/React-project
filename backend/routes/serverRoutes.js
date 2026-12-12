const express = require('express');
const { body } = require('express-validator');
const serverController = require('../controllers/serverController');
const channelController = require('../controllers/channelController');
const voiceController = require('../controllers/voiceController');
const { protect } = require('../middleware/auth');
const { loadServerContext, requirePermission, requireAnyPermission } = require('../middleware/authorize');
const { upload } = require('../middleware/upload');
const { uploadLimiter } = require('../middleware/rateLimiter');
const validate = require('../middleware/validate');

const router = express.Router();

// Public invite preview (optional auth)
router.get('/invites/:code/preview', serverController.getInviteInfo);

router.use(protect);

// Server discovery & user's servers
router.get('/discover', serverController.discoverServers);
router.get('/', serverController.getMyServers);

router.post(
  '/',
  [
    body('name')
      .trim()
      .isLength({ min: 2, max: 80 })
      .withMessage('Server name must be 2 to 80 characters'),
  ],
  validate,
  serverController.createServer
);

// Invite join
router.post('/invites/:code/join', serverController.joinByInvite);

// Join public server
router.post('/:serverId/join', serverController.joinPublicServer);

// Server-scoped routes
router.get('/:serverId', loadServerContext(), serverController.getServerById);
router.put(
  '/:serverId',
  loadServerContext(),
  requirePermission('manageServer'),
  serverController.updateServer
);
router.put(
  '/:serverId/icon',
  loadServerContext(),
  requirePermission('manageServer'),
  uploadLimiter,
  upload.single('icon'),
  serverController.uploadServerIcon
);
router.delete('/:serverId', loadServerContext(), serverController.deleteServer);
router.post('/:serverId/leave', loadServerContext(), serverController.leaveServer);
router.post(
  '/:serverId/transfer-ownership',
  loadServerContext(),
  serverController.transferOwnership
);

// Channels under a server
router.post(
  '/:serverId/channels',
  loadServerContext(),
  requirePermission('manageChannels'),
  [body('name').trim().notEmpty().withMessage('Channel name is required')],
  validate,
  channelController.createChannel
);
router.get(
  '/:serverId/channels/search',
  loadServerContext(),
  channelController.searchChannels
);

// Invites under a server
router.post(
  '/:serverId/invites',
  loadServerContext(),
  requirePermission('createInvites'),
  serverController.createInvite
);
router.get(
  '/:serverId/invites',
  loadServerContext(),
  requireAnyPermission(['createInvites', 'manageServer']),
  serverController.getServerInvites
);
router.delete(
  '/:serverId/invites/:inviteId',
  loadServerContext(),
  requirePermission('manageServer'),
  serverController.revokeInvite
);

// Member moderation
router.post(
  '/:serverId/members/:userId/kick',
  loadServerContext(),
  requirePermission('kickMembers'),
  serverController.kickMember
);
router.post(
  '/:serverId/members/:userId/ban',
  loadServerContext(),
  requirePermission('banMembers'),
  serverController.banMember
);
router.delete(
  '/:serverId/bans/:userId',
  loadServerContext(),
  requirePermission('banMembers'),
  serverController.unbanMember
);

// Roles & permissions
router.get('/:serverId/roles', loadServerContext(), serverController.getRoles);
router.post(
  '/:serverId/roles',
  loadServerContext(),
  requirePermission('manageRoles'),
  serverController.createRole
);
router.put(
  '/:serverId/roles/:roleId',
  loadServerContext(),
  requirePermission('manageRoles'),
  serverController.updateRole
);
router.delete(
  '/:serverId/roles/:roleId',
  loadServerContext(),
  requirePermission('manageRoles'),
  serverController.deleteRole
);
router.put(
  '/:serverId/members/:userId/roles',
  loadServerContext(),
  requirePermission('manageRoles'),
  serverController.assignMemberRoles
);

// Audit log & active voice sessions
router.get(
  '/:serverId/audit-logs',
  loadServerContext(),
  requirePermission('viewAuditLog'),
  serverController.getAuditLogs
);
router.get(
  '/:serverId/voice-sessions',
  loadServerContext(),
  voiceController.getServerVoiceSessions
);

module.exports = router;
