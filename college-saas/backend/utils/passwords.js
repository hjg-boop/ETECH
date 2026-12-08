const crypto = require("crypto");

// Readable random password (no 0/O/1/l/I confusion) for accounts we create on someone's behalf.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
const randomPassword = (length = 8) => Array.from(crypto.randomBytes(length), (b) => ALPHABET[b % ALPHABET.length]).join("");

module.exports = { randomPassword, ALPHABET };
