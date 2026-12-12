const express = require('express');
const userController = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { uploadLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.use(protect);

router.get('/search', userController.searchUsers);
router.get('/recent', userController.getRecentlyActive);
router.put('/profile', userController.updateProfile);
router.put('/avatar', uploadLimiter, upload.single('avatar'), userController.uploadAvatar);
router.put('/settings', userController.updateSettings);
router.get('/:userId', userController.getUserProfile);

module.exports = router;
