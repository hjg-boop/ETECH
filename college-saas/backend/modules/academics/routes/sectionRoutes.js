const express = require('express');
const router = express.Router();

const pg = require('../controllers/academicController');
const { authorize } = require('../../../middleware/authMiddleware');
const { protectPostgres } = require('../../../middleware/postgresAuthMiddleware');
const handlers = pg;
router.use(protectPostgres);
router.get('/', handlers.getSections);
router.post('/', authorize('admin', 'hod'), handlers.createSection);
router.delete('/:id', authorize('admin', 'hod'), handlers.deleteSection);
module.exports = router;
