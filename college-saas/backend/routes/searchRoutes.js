const express = require("express");
const router = express.Router();

const { globalSearch } = require("../controllers/postgres/searchController");

router.get("/", require("../middleware/postgresAuthMiddleware").protectPostgres, globalSearch);

module.exports = router;
