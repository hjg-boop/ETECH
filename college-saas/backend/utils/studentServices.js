/**
 * Where the student lives and how they travel, and what that means for their fees.
 *   residence      "hosteller" | "day_scholar"   -> the hostel fee applies only to hostellers
 *   usesCollegeBus true | false                  -> the transport fee applies only to bus users
 * Everyone always has the mandatory college fee. The student record is the source of truth; the fee account's
 * hostel/transport services are kept in line with it (syncFeeServices).
 */
const RESIDENCES = ["day_scholar", "hosteller"];

// Excel/form friendly: "Hosteller", "hostel", "Day Scholar", "day", ... Blank means the default (day scholar).
const parseResidence = (v) => {
  const s = String(v ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (s === "") return "day_scholar";
  if (["hosteller", "hostel", "hostler", "hosteler", "hostellers", "hostelite"].includes(s)) return "hosteller";
  if (["dayscholar", "day", "dayscholars", "dayscholer", "dayscolar"].includes(s)) return "day_scholar";
  return null; // not recognised
};

const parseYesNo = (v) => {
  if (typeof v === "boolean") return v;
  const s = String(v ?? "").trim().toLowerCase();
  if (["yes", "y", "true", "1"].includes(s)) return true;
  if (["", "no", "n", "false", "0"].includes(s)) return false;
  return null;
};

// Validate the two fields from a request body (create/update/import). Returns { value } with only what was supplied,
// or { error }.
const stayFields = (src = {}) => {
  const value = {};
  if (src.residence !== undefined) {
    const r = parseResidence(src.residence);
    if (!r) return { error: "Residence must be Hosteller or Day scholar" };
    value.residence = r;
  }
  if (src.usesCollegeBus !== undefined) {
    const b = parseYesNo(src.usesCollegeBus);
    if (b === null) return { error: "Uses college bus must be Yes or No" };
    value.usesCollegeBus = b;
  }
  return { value };
};

// What must change on a fee account to match the student record. Pure: easy to test.
const planServiceChanges = (student, account) => {
  const wantHostel = student.residence === "hosteller";
  const wantTransport = student.usesCollegeBus === true;
  const changes = [];
  if (Boolean(account.hostelOpted) !== wantHostel) changes.push({ category: "hostel", enable: wantHostel });
  if (Boolean(account.transportOpted) !== wantTransport) changes.push({ category: "transport", enable: wantTransport });
  return changes;
};

const LABEL = { hostel: "hostel", transport: "bus (transport)" };

/**
 * Bring the current year's fee account in line with the student record. NEVER throws: the student is saved
 * regardless, and anything that could not be applied comes back as a plain-language warning
 * (e.g. the hostel fee has not been set up yet, or money was already paid toward a charge being removed).
 */
const syncFeeServices = async (student, userId, deps, { isNew = false } = {}) => {
  const { ensureFeeAccount, setService } = deps.fees;
  const warnings = [];
  // A brand-new day scholar without the bus has nothing to add: no need to open (or complain about) a fee account.
  if (isNew && student.residence !== "hosteller" && student.usesCollegeBus !== true) return { warnings };
  let account;
  try {
    account = await ensureFeeAccount(student._id, undefined, userId);
  } catch (err) {
    return { warnings: [`The fee account could not be opened yet: ${err.message}`] };
  }
  for (const { category, enable } of planServiceChanges(student, account)) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await setService(account, category, enable, { addedBy: userId });
    } catch (err) {
      warnings.push(`The ${LABEL[category]} fee was not ${enable ? "added" : "removed"}: ${err.message}`);
    }
  }
  return { warnings };
};

module.exports = { RESIDENCES, parseResidence, parseYesNo, stayFields, planServiceChanges, syncFeeServices };
