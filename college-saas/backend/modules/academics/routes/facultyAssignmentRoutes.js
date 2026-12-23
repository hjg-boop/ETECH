const express = require('express');
const router = express.Router();

const pg = require('../controllers/academicController');
const { authorize } = require('../../../middleware/authMiddleware');
const { protectPostgres } = require('../../../middleware/postgresAuthMiddleware');
const handlers = pg;
router.use(protectPostgres);
router.get('/mine', authorize('faculty'), handlers.getMyAssignments);
router.get('/', authorize('admin', 'hod'), handlers.getAssignments);
router.post('/', authorize('admin', 'hod'), handlers.createAssignment);
router.delete('/:id', authorize('admin', 'hod'), handlers.deleteAssignment);
module.exports = router;
