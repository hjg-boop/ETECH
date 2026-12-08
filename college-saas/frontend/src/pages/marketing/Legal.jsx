import React from "react";
import { Link } from "react-router-dom";
import "./marketing.css";

const PLATFORM = import.meta.env.VITE_PLATFORM_NAME || "Campus Cloud";
const COMPANY = import.meta.env.VITE_COMPANY_NAME || PLATFORM;
const EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || "support@example.com";
const ADDRESS = import.meta.env.VITE_COMPANY_ADDRESS || "";
const JURISDICTION = import.meta.env.VITE_JURISDICTION || "India";
export const LEGAL_VERSION = "2026-11";

const Page = ({ title, children }) => (
  <div className="mk">
    <div className="mk-wrap" style={{ maxWidth: 820 }}>
      <nav className="mk-nav"><Link to="/" className="mk-brand">{PLATFORM}</Link></nav>
      <article style={{ lineHeight: 1.7, paddingBottom: 40 }}>
        <h1>{title}</h1>
        <p className="mk-sub">Version {LEGAL_VERSION}</p>
        {children}
        <p className="mk-sub" style={{ marginTop: 30 }}>Questions about this page? Write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p>
      </article>
    </div>
  </div>
);
const H = ({ children }) => <h2 style={{ marginTop: 28, fontSize: 20 }}>{children}</h2>;

export const Terms = () => (
  <Page title="Terms of Service">
    <p>These terms govern your college's use of {PLATFORM}, a college management service operated by {COMPANY}{ADDRESS ? `, ${ADDRESS}` : ""} ("we", "us"). By creating a college portal you confirm that you are authorised to accept them for your institution ("the College").</p>
    <H>1. The service</H>
    <p>We provide a hosted portal for admissions enquiries, student and staff records, attendance, examinations, fees, certificates and related features, with a separate, isolated space for each college. Features depend on the plan the College chooses.</p>
    <H>2. Accounts and responsibilities</H>
    <p>The College is responsible for the accuracy of the information it enters, for the people it gives access to, and for keeping passwords and driver links confidential. The College must have the right to collect and process the personal information of its students, parents and staff, and must tell them how it is used.</p>
    <H>3. Acceptable use</H>
    <p>You must not misuse the service: no unlawful content, no attempts to access another college's data, no disrupting or reverse-engineering the service, and no sending unsolicited messages through the messaging features.</p>
    <H>4. Plans, trial and payment</H>
    <p>New colleges receive a free trial. After that, a paid plan is required to keep making changes. Fees are shown on our pricing page and are charged in advance for the period selected. If a subscription ends or a payment fails, the portal becomes read-only after a grace period; the College's data is not deleted because of non-payment. Taxes are charged where applicable. Parent SMS/WhatsApp alerts are subject to the monthly allowance of the plan.</p>
    <H>5. The College's data</H>
    <p>The College owns its data. We use it only to provide the service. The College can download all of its data at any time from the admin settings. If the College asks us to delete its account, we delete its data, except where the law requires us to keep something.</p>
    <H>6. Availability and changes</H>
    <p>We work to keep the service available but do not promise uninterrupted operation. We may improve or change features, and will give reasonable notice of changes that materially reduce what the College paid for.</p>
    <H>7. Suspension and termination</H>
    <p>Either party may end the agreement at any time. We may suspend access that breaks these terms or puts the service or other colleges at risk. On termination the College can export its data for a reasonable period before deletion.</p>
    <H>8. Liability</H>
    <p>To the extent the law allows, the service is provided "as is", and our total liability for any claim is limited to the fees the College paid in the three months before the claim. We are not liable for indirect losses. Nothing here limits liability that cannot be limited by law.</p>
    <H>9. Governing law</H>
    <p>These terms are governed by the laws of {JURISDICTION}. Disputes will first be discussed in good faith, and otherwise go to the competent courts in {JURISDICTION}.</p>
    <H>10. Changes to these terms</H>
    <p>If we change these terms materially we will ask the College's administrator to accept the new version.</p>
  </Page>
);

export const Privacy = () => (
  <Page title="Privacy Policy">
    <p>This policy explains how {COMPANY} handles personal information in {PLATFORM}. Colleges are in control of the information about their own students, parents and staff; we process it on the College's behalf to run the service.</p>
    <H>1. Information we handle</H>
    <ul>
      <li><strong>College administrators:</strong> name, email, password (stored only as a one-way hash), and activity in the portal.</li>
      <li><strong>Students, parents and staff</strong> (entered by the College): names, contact details, roll numbers, parent/guardian details, attendance, marks, fee records, photographs, documents, and bus allocation.</li>
      <li><strong>Visitors</strong> who send an admission enquiry: the name, phone, email and message they submit.</li>
      <li><strong>Live bus location:</strong> only the latest position of a bus during a trip, shared by the driver's phone; it is not kept after the trip ends.</li>
      <li><strong>Technical data:</strong> basic logs needed to keep the service secure and working.</li>
    </ul>
    <H>2. Why we use it</H>
    <p>To provide and secure the service, send messages the College has chosen to send (for example password resets, result and fee alerts), handle billing, and respond to support requests. We do not sell personal information and we do not use students' or parents' information for advertising.</p>
    <H>3. Who it is shared with</H>
    <p>Only with service providers that help us operate: cloud hosting, managed database, file storage, email/SMS/WhatsApp delivery, and payment processing. They may process data only to provide their service to us. We may also disclose information when the law requires it.</p>
    <H>4. Where it is stored and for how long</H>
    <p>Information is kept for as long as the College's account is active. When a College asks us to delete its account, we delete its data, except where we must keep limited records for legal or accounting reasons. Colleges can export their data at any time.</p>
    <H>5. Security</H>
    <p>Each college's data is logically separated from every other college's. Passwords are hashed, access is role-based, and we use secure connections. No system is perfectly secure, so please use strong passwords and tell us promptly about anything suspicious.</p>
    <H>6. Your rights</H>
    <p>Students, parents and staff should contact their College first to access, correct or delete their information, since the College decides how it is used. You can also write to us and we will help route or fulfil the request. Where India's Digital Personal Data Protection Act applies, you may also have rights to access, correction, erasure and grievance redressal.</p>
    <H>7. Children</H>
    <p>Some students may be under 18. Their information is entered and managed by the College, and parents or guardians can contact the College about it.</p>
    <H>8. Contact and grievances</H>
    <p>Write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>{ADDRESS ? ` or ${ADDRESS}` : ""}. We will acknowledge your request promptly and respond within a reasonable time.</p>
    <H>9. Changes</H>
    <p>We will update this page when our practices change and show the new version number above.</p>
  </Page>
);
