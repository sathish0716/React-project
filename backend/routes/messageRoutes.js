const express = require('express');
const messageController = require('../controllers/messageController');
const { protect } = require('../middleware/auth');
const { loadServerContext } = require('../middleware/authorize');
const { upload } = require('../middleware/upload');
const { uploadLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.use(protect);

// Search messages
router.get('/search', messageController.searchMessages);

// Direct Message & Group Conversations
router.get('/conversations', messageController.getConversations);
router.post('/conversations/dm', messageController.createOrGetDM);
router.post('/conversations/group', messageController.createGroupDM);
router.get('/conversations/:conversationId', messageController.getConversationMessages);
router.post(
  '/conversations/:conversationId',
  uploadLimiter,
  upload.array('attachments', 5),
  messageController.sendConversationMessage
);
router.post('/conversations/:conversationId/read', messageController.markConversationRead);

// Channel Messages
router.get(
  '/channel/:channelId',
  loadServerContext('channel'),
  messageController.getChannelMessages
);
router.post(
  '/channel/:channelId',
  loadServerContext('channel'),
  uploadLimiter,
  upload.array('attachments', 5),
  messageController.sendChannelMessage
);

// Message Actions
router.put('/:messageId', messageController.editMessage);
router.delete('/:messageId', messageController.deleteMessage);
router.post('/:messageId/pin', messageController.togglePinMessage);
router.post('/:messageId/reactions', messageController.toggleReaction);

module.exports = router;
