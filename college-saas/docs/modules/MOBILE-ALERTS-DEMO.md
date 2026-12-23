# Mobile portal, parent alerts and sales demo

## Mobile portal

Open the college's own URL on a phone. On the sign-in screen or in the student or parent workspace, choose **Install portal**. When the browser doesn't offer the install prompt, the button shows Safari and Chrome home screen steps. The installed web app shows a basic reconnect page offline. College records and requests still require a connection.

## Parent alerts

Deploy the backend with the migration **202612140001_parent_delivery_status**. Use `npm run db:migrate:deploy` from the backend. Configure these environment variables on the backend service only:

- `SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`
- `TWILIO_SMS_FROM` for SMS and `TWILIO_WHATSAPP_FROM` for WhatsApp
- Approved `TWILIO_WHATSAPP_{ABSENCE,FEE,RESULT,TEST}_CONTENT_SID` templates. Use `{{1}}` for the college name in each respective template. Where your SMS sender requires content templates, configure the corresponding `TWILIO_SMS_*_CONTENT_SID` entries.
- Set up the sender, recipient opt-in and template approvals with your provider before testing.

Go to **Admin → Alerts & Messaging** and send a test to a consenting test recipient for each channel. Open **Delivery activity → Check status**. A message accepted by the provider may still fail to deliver. Verify receipt on the phone. Configure parent phone numbers before turning on alerts.

Absence alerts begin on the first save of a session dated today in India. Later corrections do not send duplicates. The request saves attendance before dispatch starts. An interruption of the server can stop in-progress dispatch, so check the delivery history when a message is missing. Fee reminders remain admin initiated and result alerts run when mid results are published. WhatsApp templates should provide a brief event-specific notification and send the recipient back to the college portal for details.

## Sales demo

Open `/try-demo` directly or select **Try demo college** on the marketing home. Mark sample attendance as faculty, view Ravi's sample alert as a parent, and review attendance/fee balances as principal. The demo keeps sample actions in memory in the current browser. It needs no demo credentials, student records or live provider.

## Other roadmap items

- Admissions has enquiries and follow-up. End-to-end admissions with documents, application payments and merit list publication remains to be built.
- Faculty can already mark a class and edit a saved session. QR attendance and a faster phone workflow remain.
- Admin/HOD reports and existing module-specific export and print functions are present. The unified fee-defaulter and attendance-shortage exports remain.
- Student and faculty import tools exist. A single college onboarding wizard remains.
