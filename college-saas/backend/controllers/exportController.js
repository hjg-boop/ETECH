const asyncHandler = require("express-async-handler");
const exportData = asyncHandler(async (req, res) => {
  const { once } = require("node:events");
  const tenantId = String(req.tenant._id);
  const sources = require("../services/postgres/tenantExport").postgresSources(tenantId);
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  const write = async (part) => {
    if (controller.signal.aborted) throw controller.signal.reason;
    if (!res.write(part)) await once(res, "drain", { signal: controller.signal });
  };
  res.set({
    "Content-Type": "application/json; charset=utf-8",
    "Content-Disposition": `attachment; filename="${req.tenant.slug}-data-export-${new Date().toISOString().slice(0, 10)}.json"`,
  });
  try {
    const header = { exportedAt: new Date().toISOString(), college: { name: req.tenant.name, slug: req.tenant.slug } };
    await write(JSON.stringify(header).slice(0, -1) + ',"data":{');
    let firstModel = true;
    for (const [name, { rows }] of [...sources].sort(([left], [right]) => left.localeCompare(right))) {
      await write(`${firstModel ? "" : ","}${JSON.stringify(name)}:[`);
      firstModel = false;
      let first = true;
      for await (const row of rows()) {
        await write(`${first ? "" : ","}${JSON.stringify(row)}`);
        first = false;
      }
      await write("]");
    }
    res.end("}}");
    await require("../services/postgres/audit").audit(req, tenantId, { action: "Exported college data", module: "settings" });
  } catch (error) {
    if (controller.signal.aborted) return;
    if (!res.headersSent) throw error;
    console.error("College data export failed:", error.message);
    res.destroy();
  }
});

module.exports = { exportData };
