const crypto = require('crypto');

// Mongo ObjectIds are 24 hexadecimal characters. Keeping this shape means
// existing clients can continue treating IDs as opaque strings during cutover.
function newId() {
  return crypto.randomBytes(12).toString('hex');
}

module.exports = { newId };
