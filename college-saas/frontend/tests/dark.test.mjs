import assert from "node:assert/strict";
import fs from "node:fs";
const { darkDeclaration, generate, parseHex } = await import("../scripts/gen-dark.mjs");

// light surfaces go dark; tints too; brand colours and gradients are left alone
assert.equal(darkDeclaration("background", "#fff"), "background: #16213a");
assert.equal(darkDeclaration("background-color", "var(--white)"), "background-color: #16213a");
assert.equal(darkDeclaration("background", "#eef4ff"), "background: #1b2946", "pale blue tint becomes a dark surface");
assert.equal(darkDeclaration("background", "#ffd54a"), null, "strongly coloured backgrounds keep their colour");
assert.equal(darkDeclaration("background", "#f3f4f6"), "background: #1b2946");
assert.equal(darkDeclaration("background", "#1769e0"), null, "brand colour untouched");
assert.equal(darkDeclaration("background", "linear-gradient(#fff, #eee)"), null);
assert.equal(darkDeclaration("background", "url(x.png)"), null);
// text
assert.equal(darkDeclaration("color", "var(--ink)"), "color: #cfe0ff");
assert.equal(darkDeclaration("color", "#1f2428"), "color: #e3eaf7");
assert.equal(darkDeclaration("color", "#16834f"), null, "coloured text keeps its hue");
assert.equal(darkDeclaration("color", "#fff"), null, "white text on colour stays white");
assert.equal(darkDeclaration("color", "#fff !important"), null);
// borders
assert.equal(darkDeclaration("border", "1px solid #e1e8f2"), "border: 1px solid #2b3b58");
assert.equal(darkDeclaration("border-bottom", "1px solid #1769e0"), null);
assert.equal(parseHex("#abc").join(","), "170,187,204");

// the generated stylesheet: balanced, scoped to dark, never touches the memo or marketing styles
const css = fs.readFileSync(new URL("../src/styles/dark.css", import.meta.url), "utf8");
assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, "balanced braces");
assert.ok(css.includes(':root[data-theme="dark"] .card'));
assert.ok(!/\.memo|\.mk\b|\.mk-/.test(css), "paper memo and marketing pages are not themed here");
assert.ok(css.split("\n").filter((l) => /^[^\s:/}{*]/.test(l)).length === 0, "every rule is under :root[data-theme=dark]");

// comma lists, @media-nested rules and keyframes
const out = generate([".a, .b { background: #fff; }\n@media (max-width: 1px) { .c { color: var(--ink); } }\n@keyframes k { from { background: #fff } to { background: #fff } }\n.memo .x { background: #fff }"]);
assert.equal(out.length, 2);
assert.ok(out[0].includes(':root[data-theme="dark"] .a,') && out[0].includes(':root[data-theme="dark"] .b'));
assert.ok(out[1].includes(".c"));
console.log("dark mode generator: all assertions passed");
