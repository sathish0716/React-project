const express = require('express');
const channelController = require('../controllers/channelController');
const { protect } = require('../middleware/auth');
const { loadServerContext, requirePermission } = require('../middleware/authorize');

const router = express.Router();

router.use(protect);

router.get('/:channelId', loadServerContext('channel'), channelController.getChannelDetails);
router.put(
  '/:channelId',
  loadServerContext('channel'),
  requirePermission('manageChannels'),
  channelController.updateChannel
);
router.delete(
  '/:channelId',
  loadServerContext('channel'),
  requirePermission('manageChannels'),
  channelController.deleteChannel
);

module.exports = router;
