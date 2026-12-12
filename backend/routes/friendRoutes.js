const express = require('express');
const friendController = require('../controllers/friendController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', friendController.getFriendsOverview);
router.post('/request', friendController.sendFriendRequest);
router.post('/request/:requestId/accept', friendController.acceptFriendRequest);
router.post('/request/:requestId/reject', friendController.rejectFriendRequest);
router.post('/request/:requestId/cancel', friendController.cancelFriendRequest);
router.delete('/:userId', friendController.removeFriend);
router.post('/:userId/block', friendController.blockUser);
router.delete('/:userId/block', friendController.unblockUser);

module.exports = router;
