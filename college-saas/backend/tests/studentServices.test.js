const test = require("node:test");
const assert = require("node:assert/strict");
const { parseResidence, parseYesNo, stayFields, planServiceChanges, syncFeeServices } = require("../utils/studentServices");

test("residence: friendly spellings, blank = day scholar, junk rejected", () => {
  ["Hosteller", "hostel", "HOSTLER", " Hosteler ", "hostelite"].forEach((v) => assert.equal(parseResidence(v), "hosteller", v));
  ["Day Scholar", "day-scholar", "DAY", "dayscholar", "Day_Scholar", "", undefined, null].forEach((v) => assert.equal(parseResidence(v), "day_scholar", String(v)));
  ["maybe", "boarding", "12"].forEach((v) => assert.equal(parseResidence(v), null, v));
});

test("uses bus: yes/no spellings, blank = no, junk rejected", () => {
  ["Yes", "y", "TRUE", "1", true].forEach((v) => assert.equal(parseYesNo(v), true, String(v)));
  ["No", "n", "false", "0", "", undefined, false].forEach((v) => assert.equal(parseYesNo(v), false, String(v)));
  ["maybe", "2", "yep"].forEach((v) => assert.equal(parseYesNo(v), null, v));
});

test("form fields: only what was sent is returned; bad values give a clear error", () => {
  assert.deepEqual(stayFields({}).value, {});
  assert.deepEqual(stayFields({ residence: "Hosteller", usesCollegeBus: "Yes" }).value, { residence: "hosteller", usesCollegeBus: true });
  assert.deepEqual(stayFields({ usesCollegeBus: false }).value, { usesCollegeBus: false });
  assert.match(stayFields({ residence: "castle" }).error, /Hosteller or Day scholar/);
  assert.match(stayFields({ usesCollegeBus: "perhaps" }).error, /Yes or No/);
});

test("the fee account follows the student record: hostel only for hostellers, transport only for bus users", () => {
  const acct = (hostelOpted, transportOpted) => ({ hostelOpted, transportOpted });
  assert.deepEqual(planServiceChanges({ residence: "day_scholar", usesCollegeBus: false }, acct(false, false)), [], "day scholar, no bus: college fee only");
  assert.deepEqual(planServiceChanges({ residence: "hosteller", usesCollegeBus: false }, acct(false, false)), [{ category: "hostel", enable: true }]);
  assert.deepEqual(planServiceChanges({ residence: "day_scholar", usesCollegeBus: true }, acct(false, false)), [{ category: "transport", enable: true }]);
  assert.deepEqual(planServiceChanges({ residence: "hosteller", usesCollegeBus: true }, acct(false, false)).map((c) => c.category).sort(), ["hostel", "transport"]);
  assert.deepEqual(planServiceChanges({ residence: "day_scholar", usesCollegeBus: false }, acct(true, true)), [{ category: "hostel", enable: false }, { category: "transport", enable: false }], "moved out of the hostel / stopped the bus");
  assert.deepEqual(planServiceChanges({ residence: "hosteller", usesCollegeBus: true }, acct(true, true)), [], "nothing to do when already in line");
  assert.deepEqual(planServiceChanges({}, acct(false, false)), [], "a student with nothing recorded is treated as day scholar / no bus");
});

const fakeFees = (account, failFor = {}) => {
  const calls = [];
  return {
    calls,
    fees: {
      ensureFeeAccount: async () => account,
      setService: async (acc, category, enable) => { if (failFor[category]) throw new Error(failFor[category]); calls.push([category, enable]); },
    },
  };
};

test("sync applies the changes and never throws: a missing hostel fee becomes a plain-language warning", async () => {
  const ok = fakeFees({ hostelOpted: false, transportOpted: false });
  const r1 = await syncFeeServices({ _id: "s1", residence: "hosteller", usesCollegeBus: true }, "u1", { fees: ok.fees });
  assert.deepEqual(r1.warnings, []);
  assert.deepEqual(ok.calls.sort(), [["hostel", true], ["transport", true]].sort());

  const bad = fakeFees({ hostelOpted: false, transportOpted: false }, { hostel: "The hostel fee has not been set up for 2026-27. Ask the admin to add it first." });
  const r2 = await syncFeeServices({ _id: "s1", residence: "hosteller", usesCollegeBus: true }, "u1", { fees: bad.fees });
  assert.equal(r2.warnings.length, 1);
  assert.match(r2.warnings[0], /hostel fee was not added.*not been set up/);
  assert.deepEqual(bad.calls, [["transport", true]], "the other service is still applied");

  const paid = fakeFees({ hostelOpted: true, transportOpted: false }, { hostel: "Payments have already been made toward the hostel fee, so it cannot be removed" });
  const r3 = await syncFeeServices({ _id: "s1", residence: "day_scholar", usesCollegeBus: false }, "u1", { fees: paid.fees });
  assert.match(r3.warnings[0], /hostel fee was not removed.*Payments have already/);

  const noAccount = await syncFeeServices({ _id: "s1", residence: "hosteller" }, "u1", { fees: { ensureFeeAccount: async () => { throw new Error("No college fee for this year"); }, setService: async () => {} } });
  assert.match(noAccount.warnings[0], /fee account could not be opened/);
});

test("a brand-new day scholar without the bus never opens (or complains about) a fee account", async () => {
  let opened = 0;
  const deps = { fees: { ensureFeeAccount: async () => { opened++; throw new Error("No college fee configured"); }, setService: async () => {} } };
  const r = await syncFeeServices({ _id: "s", residence: "day_scholar", usesCollegeBus: false }, "u", deps, { isNew: true });
  assert.deepEqual(r.warnings, []);
  assert.equal(opened, 0);
  // but an existing student being moved out of the hostel does need the account
  const r2 = await syncFeeServices({ _id: "s", residence: "day_scholar", usesCollegeBus: false }, "u", deps);
  assert.equal(opened, 1);
  assert.equal(r2.warnings.length, 1);
});
