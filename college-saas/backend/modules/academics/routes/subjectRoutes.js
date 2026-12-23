const express = require('express');
const router = express.Router();

const pg = require('../controllers/academicController');
const { authorize } = require('../../../middleware/authMiddleware');
const { protectPostgres } = require('../../../middleware/postgresAuthMiddleware');
const handlers = pg;
router.use(protectPostgres);
router.get('/mine', authorize('faculty'), handlers.getMySubjects);
router.get('/', handlers.getSubjects);
router.post('/', authorize('admin'), handlers.createSubject);
router.get('/:id', handlers.getSubjectById);
router.put('/:id', authorize('admin'), handlers.updateSubject);
router.delete('/:id', authorize('admin'), handlers.deleteSubject);
module.exports = router;
