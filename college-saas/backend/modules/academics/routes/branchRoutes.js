const express = require('express');
const router = express.Router();

const pg = require('../controllers/academicController');
const { authorize } = require('../../../middleware/authMiddleware');
const { protectPostgres } = require('../../../middleware/postgresAuthMiddleware');
const handlers = pg;
const guard = protectPostgres;
router.get('/public', handlers.getPublicBranches);
router.get('/', guard, handlers.getBranches);
router.post('/', guard, authorize('admin'), handlers.createBranch);
router.put('/:id', guard, authorize('admin'), handlers.updateBranch);
router.delete('/:id', guard, authorize('admin'), handlers.deleteBranch);
module.exports = router;
