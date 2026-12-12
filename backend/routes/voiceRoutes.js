const express = require('express');
const voiceController = require('../controllers/voiceController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/ice-servers', voiceController.getIceServers);

module.exports = router;
