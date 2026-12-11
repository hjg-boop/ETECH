const express = require("express");
const router = express.Router();

const { getBooks, createBook, updateBook, deleteBook, issueBook, returnBook, renewBook, settleFine, getIssues, exportIssues, getMyIssues, getFinePolicy, saveFinePolicy } = require("../controllers/postgres/libraryController");
const { staffAccess } = require("../middleware/staffAccess");
const { authorize } = require("../middleware/authMiddleware");
const manage = staffAccess("librarian");
const { requireFeature } = require("../middleware/tenantMiddleware");

router.use(require("../middleware/postgresAuthMiddleware").protectPostgres);
router.use(requireFeature("library"));
router.get("/students", manage, require("../controllers/postgres/studentLookup"));
const { singleSpreadsheetUpload } = require("../middleware/uploadMiddleware");
const { template, bulk } = require("../services/postgres/libraryBulk");

router.get("/books/template/:format", manage, template);
router.post("/books/bulk/:action", manage, singleSpreadsheetUpload("file"), bulk);
router.get("/books", getBooks); // any logged-in role can search the catalog
router.get("/fine-policy", manage, getFinePolicy);
router.put("/fine-policy", manage, saveFinePolicy);
router.post("/books", manage, createBook);
router.put("/books/:id", manage, updateBook);
router.delete("/books/:id", manage, deleteBook);

const inventory = require("../services/postgres/libraryInventory");
router.get("/books/:bookId/copies", manage, inventory.list);
router.post("/books/:bookId/copies", manage, inventory.register);
router.patch("/books/:bookId/copies/:copyId", manage, inventory.condition);

const reservations = require("../services/postgres/libraryReservations");
router.get("/reservations/mine", authorize("student"), reservations.list);
router.post("/reservations", authorize("student"), reservations.create);
router.patch("/reservations/mine/:id/cancel", authorize("student"), reservations.cancel);
router.get("/reservations", manage, reservations.list);
router.patch("/reservations/:id/cancel", manage, reservations.cancel);

router.get("/issues/mine", authorize("student"), getMyIssues);
router.get("/issues/export", manage, exportIssues);
router.get("/issues", manage, getIssues);
router.post("/issues", manage, issueBook);
router.put("/issues/:id/renew", manage, renewBook);
router.put("/issues/:id/return", manage, returnBook);
router.patch("/issues/:id/fine", manage, settleFine);

module.exports = router;
