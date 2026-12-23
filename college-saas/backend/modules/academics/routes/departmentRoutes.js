const express = require('express');
const router = express.Router();

const pg = require('../controllers/academicController');
const { authorize } = require('../../../middleware/authMiddleware');
const { protectPostgres } = require('../../../middleware/postgresAuthMiddleware');
const handlers = pg;
const guard = protectPostgres;
router.get('/public', handlers.getPublicDepartments);
router.get('/', guard, handlers.getDepartments);
router.post('/', guard, authorize('admin'), handlers.createDepartment);
router.put('/:id', guard, authorize('admin'), handlers.updateDepartment);
router.delete('/:id', guard, authorize('admin'), handlers.deleteDepartment);
module.exports = router;
