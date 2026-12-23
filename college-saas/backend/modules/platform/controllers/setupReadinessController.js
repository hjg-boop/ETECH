const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");

const readiness = asyncHandler(async (req, res) => {
  const tenantId = String(req.tenant?._id || req.tenant?.id || "");
  if (!tenantId) return res.status(404).json({ success: false, message: "College context is missing" });
  const [departments, branches, faculty, students, subjects, mappedSubjects, assignments, feeHeads, gateway, paidOnlineOrders, deliveredAlerts] = await Promise.all([
    prisma.department.count({ where: { tenantId }}),
    prisma.branch.count({ where: { tenantId }}),
    prisma.faculty.count({ where: { tenantId }}),
    prisma.student.count({ where: { tenantId, studentStatus: "active" }}),
    prisma.subject.count({ where: { tenantId }}),
    prisma.subject.count({ where: { tenantId, facultyId: { not: null } }}),
    prisma.facultyAssignment.count({ where: { tenantId }}),
    prisma.feeHead.count({ where: { tenantId }}),
    prisma.paymentGateway.findUnique({ where: { tenantId }, select: { enabled: true, keyId: true, keySecretEnc: true, webhookSecretEnc: true, provider:true,mode:true }}),
    prisma.onlineOrder.count({ where: { tenantId, status: "paid" }}),
    prisma.messageDelivery.count({ where: { tenantId, channel: { in: ["sms", "whatsapp"] }, status: "delivered" }}),
  ]);
  const canteen = await prisma.canteenSettings.findUnique({where:{tenantId}});
  const canteenChecks=[];
  if(canteen?.walletEnabled) {
    const [menu,testTopups,orders]=await Promise.all([
      prisma.canteenProduct.count({where:{tenantId,available:true}}),
      prisma.canteenTopup.count({where:{tenantId,providerMode:'test',status:'credited'}}),
      prisma.canteenOrder.count({where:{tenantId,paymentMode:'wallet',status:'collected'}})
    ]);
    canteenChecks.push(
      {id:'canteen-menu',title:'Canteen menu',ok:menu>0,detail:menu+' active items',href:'/admin/campus-tools'},
      {id:'canteen-topup',title:'Canteen test top-up',ok:testTopups>0,detail:testTopups+' credited test top-ups',href:'/admin/canteen'},
      {id:'canteen-order',title:'Canteen wallet collection',ok:orders>0,detail:orders+' collected wallet orders',href:'/admin/canteen'}
    );
  }
  const checks = [
    { id: "structure", title: "Departments and branches", ok: departments > 0 && branches > 0, detail: `${departments} departments · ${branches} branches`, href: "/admin/departments" },
    { id: "subjects", title: "Subjects mapped to faculty", ok: subjects > 0 && mappedSubjects === subjects && assignments > 0, detail: `${mappedSubjects}/${subjects} subjects assigned · ${assignments} class assignments`, href: "/admin/subjects" },
    { id: "faculty", title: "Faculty accounts", ok: faculty > 0, detail: `${faculty} faculty records`, href: "/admin/faculty" },
    { id: "students", title: "Active students", ok: students > 0, detail: `${students} active students`, href: "/admin/students" },
    { id: "fees", title: "Fee rules", ok: feeHeads > 0, detail: `${feeHeads} fee rules`, href: "/admin/fee-structure" },
    { id: "payments", title: "Payment gateway configuration and captured payment", ok: Boolean(gateway?.enabled && gateway.keyId && gateway.keySecretEnc && (gateway.provider!=="razorpay"||gateway.webhookSecretEnc) && paidOnlineOrders > 0), detail: `Gateway ${gateway?.enabled ? "enabled" : "not enabled"} · ${paidOnlineOrders} captured online payments`, href: "/admin/online-payments" },
    ...canteenChecks,
    { id: "alerts", title: "Parent alert delivered", ok: deliveredAlerts > 0, detail: `${deliveredAlerts} provider-confirmed deliveries`, href: "/admin/messaging" },
  ];
  res.json({ success: true, data: { checks, readyToGoLive: checks.every((check) => check.ok) } });
});

module.exports = { readiness };
