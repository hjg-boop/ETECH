const asyncHandler = require("express-async-handler");
const { tenantUrl } = require("../../../utils/tenantUrl");
const { getTenant } = require("../../../utils/tenantContext");
const crypto = require("crypto");
const PDFDocument = require("pdfkit");

const { storeFile, deleteStoredFile } = require("../../../services/fileStorage");
const { renderToBuffer, generateQrBuffer } = require("../../../utils/pdfHelpers");
const { logActivity } = require("../../../utils/activity");
const { collegeIdentity } = require("../../../utils/collegeIdentity");

const prisma = () => require("../../../services/db/prisma");
const pg = () => require("../../identity/services/credentials");
const pgWhere = (req) => ({ tenantId: String(req.tenant._id) });
const certificateShape = (row) => ({ ...row, _id: row.id, student: pg().studentShape(row.student) || row.studentId, issuedBy: row.issuedById });

const populateOpts = [{ path: "student", populate: [{ path: "user", select: "name" }, { path: "branch" }] }];

const getCertificates = asyncHandler(async (req, res) => {
  const certificates =
  (await prisma().certificate.findMany({ where: pgWhere(req), include: { student: { include: pg().students } }, orderBy: { createdAt: "desc" } })).map(certificateShape);

  res.json({ success: true, message: "Certificates fetched", data: certificates });
});

const getMyCertificates = asyncHandler(async (req, res) => {
  const student = await pg().student(pgWhere(req).tenantId, { userId: String(req.user._id) });
  if (!student) return res.json({ success: true, message: "Certificates fetched", data: [] });
  const certificates =
  (await prisma().certificate.findMany({ where: { ...pgWhere(req), studentId: student.id }, orderBy: { createdAt: "desc" } })).map(certificateShape);

  res.json({ success: true, message: "Certificates fetched", data: certificates });
});

// @desc  Generate a certificate PDF for a student and store it.
// @route POST /api/certificates
// @access Admin
const createCertificate = asyncHandler(async (req, res) => {
  const { studentId, type, purpose } = req.body;
  if (!studentId || !["Bonafide", "Study Certificate", "Course Completion", "Other"].includes(type)) {res.status(400);throw new Error("studentId and type are required");}

  const student = await pg().student(pgWhere(req).tenantId, { id: String(studentId) });
  if (!student) {res.status(404);throw new Error("Student not found");}

  const certificateNumber = `CERT-${new Date().getFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const verificationCode = crypto.randomBytes(12).toString("hex");
  const verifyUrl = tenantUrl(getTenant(), `/verify/${verificationCode}`);

  const qrBuffer = await generateQrBuffer(verifyUrl);

  const doc = new PDFDocument({ size: "A4", margin: 60 });
  const college = await collegeIdentity();
  doc.fontSize(20).text(college.name, { align: "center" });
  doc.moveDown(0.3).fontSize(12).fillColor("#555").text(college.address || "", { align: "center" });
  doc.moveDown(2).fillColor("#000").fontSize(22).text(type.toUpperCase(), { align: "center", underline: true });
  doc.moveDown(2).fontSize(13);
  doc.text(
    `This is to certify that ${student.user.name}, bearing roll number ${student.rollNumber}, ` +
    `is/was a bona fide student of the ${student.branch?.name || "college"} branch, currently in Year ${student.year}, Semester ${student.semester}.`,
    { align: "left", lineGap: 6 }
  );
  if (purpose) doc.moveDown(1).text(`Purpose: ${purpose}`);
  doc.moveDown(1).text(`Certificate No: ${certificateNumber}`);
  doc.text(`Issue Date: ${new Date().toLocaleDateString()}`);

  doc.moveDown(3);
  const qrY = doc.y;
  doc.image(qrBuffer, 60, qrY, { width: 90 });
  doc.fontSize(9).text("Scan to verify", 60, qrY + 92);
  doc.fontSize(13).text("Authorized Signature", 400, qrY + 50, { align: "left" });
  doc.moveTo(400, qrY + 45).lineTo(530, qrY + 45).stroke();

  const pdfBuffer = await renderToBuffer(doc);
  const stored = await storeFile(req, {
    buffer: pdfBuffer,
    originalName: `${certificateNumber}.pdf`,
    mimeType: "application/pdf",
    folder: "certificates"
  });

  const payload = { type, certificateNumber, purpose, fileUrl: stored.url, publicId: stored.publicId, verificationCode };
  let certificate;
  try {
    certificate =
    certificateShape(await prisma().certificate.create({ data: {
        ...payload, ...pgWhere(req), id: require("../../../services/db/id").newId(), studentId: student.id, issuedById: String(req.user._id)
      } }));

  } catch (error) {
    await deleteStoredFile(stored).catch((cleanup) => console.error("Certificate cleanup failed:", cleanup.message));
    throw error;
  }

  await logActivity(req, { action: `Issued ${type} certificate for ${student.user.name}`, module: "certificates" });
  res.status(201).json({ success: true, message: "Certificate generated", data: certificate });
});

// @desc  Public verification - only shows that a certificate is genuine, not
//        marks/attendance/other private student data.
const verifyCertificate = asyncHandler(async (req, res) => {
  const certificate =
  await prisma().certificate.findUnique({
    where: { tenantId_verificationCode: { ...pgWhere(req), verificationCode: req.params.code } },
    include: { student: { include: pg().students } }
  });

  if (!certificate) {
    return res.json({ success: true, message: "Not found", data: { valid: false } });
  }
  res.json({
    success: true,
    message: "Certificate verified",
    data: {
      valid: true,
      type: certificate.type,
      certificateNumber: certificate.certificateNumber,
      issueDate: certificate.issueDate,
      studentName: certificate.student.user.name,
      branch: certificate.student.branch?.name
    }
  });
});

module.exports = { getCertificates, getMyCertificates, createCertificate, verifyCertificate };
