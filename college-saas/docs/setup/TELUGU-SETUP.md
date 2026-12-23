# College setup — తెలుగు

1. Platform admin గా login చేసి authenticator app తో TOTP setup చేయండి. Recovery codes భద్రంగా ఉంచండి.
2. College register చేసి email verify చేయండి. College admin login లో Settings ద్వారా MFA enable చేయండి.
3. Academic years, departments, branches సృష్టించండి. ప్రతి branch లో program type, సంవత్సరానికి terms సంఖ్య సరిచూడండి.
4. Sections, subjects, faculty assignments పూర్తి చేయండి. Timetable లో faculty కి సరైన classes ఉన్నాయో చూడండి.
5. Fee heads, cohort rules, hostel/transport charges, fine policy నమోదు చేయండి. Preview చూసి existing accounts కి apply చేయండి.
6. Student import లో dry-run preview చూడండి. తప్పులుంటే rejected rows సరిచేసి మళ్లీ upload చేయండి. Password column అవసరం లేదు. Invite delivery కోసం email provider అవసరం.
7. Parent messaging consent నమోదు చేయండి. Platform admin provider configuration లో approved templates పెట్టి test message పంపండి. Delivered status వచ్చిన తర్వాత alerts enable చేయండి.
8. Setup wizard లో checks చూడండి. Payment sandbox, message delivery, backup restore నిజంగా పరీక్షించండి. Production credentials ను ఎప్పుడూ GitHub లో upload చేయకండి.

## Cashless Canteen

1. ముందుగా PostgreSQL backup తీసుకుని staging లో migrations అమలు చేయండి. Backend లో `npm run prisma:deploy` నడపండి.
2. College Admin → Canteen → Settings లో Wallet enabled ఆన్ చేసి రోజువారీ పరిమితి, top-up మొత్తాలు సెట్ చేయండి.
3. College Razorpay keys మరియు webhook secret సురక్షితంగా సెటప్ చేయండి. Webhook URL మరియు events కోసం docs/modules/CANTEEN-WALLET-GUIDE.md చూడండి. Test payments కోసం ప్రత్యేక staging database వాడండి.
4. Menu లో ధరలు, stock, categories నమోదు చేయండి. Staff Access లో Canteen Staff workspace ఇవ్వండి.
5. Wallet లో విద్యార్థిని వెతికి RFID tag లింక్ చేయండి. కౌంటర్ వద్ద device code, token తో tag గుర్తించండి. QR లేదా roll number కూడా వాడవచ్చు.
6. Parent consent, alert settings మరియు SMS/WhatsApp provider templates సెటప్ చేయండి. నిజమైన delivery ని పరీక్షించండి.
7. Reports లో అమ్మకాలు, wallet liability, top-ups చూడండి. రోజువారీ cash settlement ను వేరే accountant approve చేయాలి.
8. Refund pending అయితే Reconciliation లో provider స్థితి చెక్ చేయండి. Dispute వస్తే wallet freeze అవుతుంది. Provider లో పరిశీలించిన తరువాతే సవరించండి.

## ఈ అప్‌గ్రేడ్ తర్వాత చేయాల్సినవి

1. ఈ sourceలో **70 migrations** ఉన్నాయి. ముందుగా backup తీసుకోండి. Backendలో `npm ci`, `npx prisma validate`, `npx prisma generate`, `npx prisma migrate deploy` నడపండి. Productionలో `db push` వాడకండి.
2. పాత login sessions మారతాయి. అందరూ మళ్లీ login అవ్వాలి. Tokens ఇప్పుడు HttpOnly cookiesలో ఉంటాయి. Vercel, Render వేర్వేరు sites అయితే backendలో `SESSION_SAME_SITE=none`, HTTPS అవసరం. Same-site custom domains అయితే `lax` వాడవచ్చు. Third-party cookies block అయితే APIకి same-origin proxy అవసరం; bearer token storage తిరిగి పెట్టకండి.
3. `CLIENT_URL`లో frontend origin, frontendలో `VITE_API_URL`తో `/api` పెట్టండి. కొత్త R2/CDN domains ఉంటే `VITE_STORAGE_ORIGINS`లో పెట్టి frontend rebuild చేయండి. CSP headersను తొలగించి payment సమస్య పరిష్కరించకండి.
4. Security settingsలో admin MFAకు grace days ఎంచుకోండి. `AUTH_FAILURE_LIMIT` డిఫాల్ట్ 5. తప్పు login ప్రయత్నాలతో lock అయితే admin తనిఖీ చేసి unlock చేయాలి. Platform unlockకు ప్రస్తుతం API మాత్రమే ఉంది.
5. స్కాలర్‌షిప్ **మంజూరైంది** అంటే ఫీజు బకాయి తగ్గదు. **అందిన మొత్తం** మాత్రమే ముందుగా college feeకు, తర్వాత ఇతర ఫీజులకు, చివరగా late fineకు కేటాయిస్తారు. వాయిదాల్లో principalకు కేటాయించిన మొత్తమే తీసివేస్తారు. అధిక grant మరో విద్యా సంవత్సరానికి ఆటోమేటిక్‌గా మారదు. Accountant previewలో balance, receipts, defaulters సరిపోల్చండి.
6. Academic progressలో CGPA, backlogs కనిపిస్తాయి. Draft marks మార్చినా పాత published result ఉంటుంది. అధికారిక correction కోసం review చేసి republish చేయాలి. Admin backlog clearanceలో కొత్త total, కారణం ఇవ్వాలి. ఇది పాత component marksను clearance totalతో భర్తీ చేస్తుంది; పాత snapshot auditలో ఉంటుంది.
7. Privacy export/anonymise తర్వాత verification report చదవండి. Shared records, immutable audit/payment records, backups, provider logs అన్నీ ఆటోమేటిక్‌గా తొలగించబడవు. External storage deletion failed/manual-review అయితే పరిష్కరించాలి.
8. తెలుగు main screens, mobile table scrolling పరీక్షించబడ్డాయి; కొన్ని dynamic/server messages, shared screens ఇంకా Englishలో ఉండవచ్చు. నిజమైన Android/iPhone, QR camera, payment checkout, SMS/WhatsApp, email delivery, backup restoreను launchకు ముందు stagingలో పరీక్షించండి.

### రోజువారీ హాజరు
Admin → Alerts & Messaging లో రోజువారీ cutoff సమయాన్ని (IST, సాధారణంగా 17:00) చివరి తరగతి తరువాత పెట్టాలి. Late-arrival policy: పూర్వపు absent అలాగే ఉంచి ఆలస్యాన్ని గుర్తించడం; cutoff తరువాత late గా మార్చడం; లేదా మొదటి పీరియడ్ అధ్యాపకుడి అనుమతి. Faculty Attendance లో ముందరి పీరియడ్ స్థితి కనిపిస్తుంది. విద్యార్థి, పేరెంట్, HOD హాజరు పేజీలో రోజు స్థితి కనిపిస్తుంది. అనుమతి ఇచ్చిన పేరెంట్లకే cutoff తరువాత consolidated alert వెళుతుంది. సందేశ provider మరియు absence/correction templates పనిచేస్తున్నాయో staging లో పరీక్షించాలి.

### గత హాజరు దిగుమతి (Attendance import)
1. College Admin → Students & studies → Import past attendance తెరవండి.
2. రోజువారీ/పీరియడ్ రికార్డులు ఉంటే Detailed period records, విషయం వారీగా మొత్తం తరగతులు మాత్రమే ఉంటే Opening balance by subject ఎంచుకోండి.
3. Excel లేదా CSV template డౌన్‌లోడ్ చేయండి. RollNumber టెక్స్ట్‌గా ఉంచండి; తేదీలు DD-MM-YYYY లేదా YYYY-MM-DD; P = Present, A = Absent, L = Late. ప్రస్తుత నమోదు సంవత్సరం/సెమిస్టర్/విషయానికి మాత్రమే రికార్డులు దిగుమతి చేయండి. గరిష్ఠంగా 5 MB, 5,000 rows.
4. Preview import నొక్కండి. Rejected rows ఉంటే download చేసి సరిచేసి మళ్లీ preview చేయండి. అన్ని rows సరిగా ఉంటే Confirm and import నొక్కండి.
5. Opening balance తేదీలకు ఇప్పటికే హాజరు రికార్డులు ఉండకూడదు. మొత్తం హాజరు శాతంలో మాత్రమే పాత aggregate కలుస్తుంది; నిర్దిష్ట రోజుల హాజరుగా చూపించబడదు. Import ద్వారా పేరెంట్లకు పాత absence సందేశాలు వెళ్లవు.
6. Import historyలో Undo batch ద్వారా మొత్తం batch ను రద్దు చేయవచ్చు. తర్వాత రికార్డుల్లో మార్పులు జరిగితే undo నిరాకరించబడుతుంది. Live records మార్చేటప్పుడు explicit replacement ఎంచుకోవాలి; పాత విద్యార్థులందరి rows ఉండాలి. నిన్నటి live records, late history లేదా approved leave ఉన్న session మార్చలేరు.

### ఉద్యోగుల My Profile 
1. Faculty/HOD/Accountant లేదా ఏ Staff Workspace అయినా → My Profile తెరవండి. Overview, Personal details, Employment terms, Onboarding, Attendance, Salary and payslips, Duties, Documents tabs ఉన్నాయి.
2. ఫోన్ నంబర్, ఫోటోను ఉద్యోగి నేరుగా మార్చవచ్చు. పేరు, హోదా, జీతం ప్రతిపాదన, బ్యాంకు ఖాతా లేదా గుర్తింపు సంఖ్య మార్పు కోసం Request a profile change ఎంచుకోండి. Admin → Staff Profile Approvals లో ఆమోదం లేదా తిరస్కరణ చేయాలి. బ్యాంకు/ID చివరి 4 అక్షరాలు మాత్రమే చూపబడతాయి. జీతం ప్రతిపాదనను ఆమోదించినా పాత పేస్లిప్ మారదు; HR payrollలో కొత్త draft/review అవసరం.
3. Attendance tabలో నెల ఎంచుకుని షిఫ్ట్‌లు, హాజరు, సెలవు, ఆలస్యపు హాజరు చూడండి. HR/Admin షిఫ్ట్ రోస్టర్ ద్వారా అధ్యాపకులు/ఇతర ఉద్యోగులకు షిఫ్ట్‌లు కేటాయించాలి. షిఫ్ట్ లేనిదాన్ని absent గా పరిగణించరు. LOP ప్రచురించిన payroll లెక్కల్లో ఉంటే మాత్రమే చూపుతుంది.
4. Salary and payslips లో స్వంత ప్రచురిత పేస్లిప్‌లు మరియు PDF, సంవత్సరపు మొత్తం చూడండి. HOD తన విభాగ హాజరు సారాంశం మాత్రమే చూస్తారు. జీతం వివరాలకు ప్రత్యేక అనుమతి అవసరం.
5. Exit tab కనిపించాలంటే admin Staff Profile Approvals లో Allow employees to start an exit request ఆన్ చేయాలి లేదా ఇప్పటికే exit record ఉండాలి. పాత పేజీ లింకులు కొత్త profile tabకి వెళ్తాయి.

## కొత్త కాలేజ్ కోడ్, ERP Import, Payments మరియు Partner

1. Marketing పేజీలో Login → College code ఎంచుకోండి. కాలేజ్ ఇచ్చిన code నమోదు చేస్తే ఆ కాలేజ్ login తెరుచుకుంటుంది.
2. College Admin → ERP Migration: CSV లేదా Excel file (200 rows, 5 MB వరకు), student / parent / staff / opening fee balance రకం ఎంచుకోండి. Columns map చేసి Preview నొక్కండి. Error rows CSV download చేసి సరిచేయండి. Total, Valid, Rejected సంఖ్యలు చూసి మాత్రమే Commit చేయండి. పాత సంవత్సరం unpaid fee balance మాత్రమే దిగుమతి చేయండి; paid receipts కాదు. Password column అవసరం లేదు; existing password-reset ద్వారా user password సెట్ చేసుకోవాలి.
3. College Admin → Online Payments: Razorpay పాత settings అలాగే ఉంటాయి. Cashfree / PayU ముందుగా test college లో మాత్రమే configure చేయండి. Renderలో ENABLE_ALTERNATIVE_PAYMENT_GATEWAYS=true, PUBLIC_API_URL=https://మీ-backend-host (చివర /api లేకుండా) సెట్ చేయండి. Live flag false ఉంచండి. Test payments, refunds, webhook replay మరియు accountant reconciliation నిజంగా పరీక్షించిన తర్వాత మాత్రమే production కోసం ఆలోచించండి. PayU కొత్త tabలో తెరుచుకుంటుంది; తిరిగి portalలో status refresh చేయండి.
4. Platform Admin → Partners: Partner account create చేసి 2FA setup చేయించండి. Partner తన portfolio మాత్రమే చూస్తాడు. Invite code college ownerకి పంపండి; owner Signupలో optional code ఇచ్చి తన password ఎంచుకుంటారు. Code ఒక్కసారి మాత్రమే పనిచేస్తుంది, 7 రోజుల్లో expire అవుతుంది. Partnerకి విద్యార్థుల private data, fees లేదా ఇతర partners కాలేజీల access లేదు.
5. Telugu switch ద్వారా student, parent, faculty, accountant screens చూడండి. అన్ని dynamic server errors మరియు పాత custom tables ఇంకా పూర్తి స్థాయిలో పరీక్షించలేదు. Test phone viewportలో నాలుగు pages సరిగా fit అయ్యాయి; నిజమైన Android/iOS phoneలో staging test చేయండి.

## చివరి సెక్యూరిటీ మరియు UI నవీకరణ
- Backend, frontend రెండింటిలో `npm ci` ఉపయోగించండి. కొత్త lockfiles తప్పనిసరి. `npm audit`, `npm audit --omit=dev` తనిఖీలు ఈ releaseలో 0 vulnerabilities చూపించాయి. Prisma major version మార్చలేదు. Productionలో `npm audit fix --force` వాడవద్దు.
- Telugu switch ద్వారా విద్యార్థి, తల్లిదండ్రులు, అధ్యాపకులు, అకౌంటెంట్ మరియు సంబంధిత shared screens మెరుగైన తెలుగు labels, dynamic templates, సందేశాలను చూపుతాయి. పేర్లు, రోల్ నంబర్లు, రికార్డు వివరాలు యథాతథం. కొత్త/తెలియని server error వచ్చినప్పుడు తెలుగు సూచనతో అసలు వివరాలు కనిపిస్తాయి.
- పట్టికలో Edit బటన్ మరియు More actions (•••) ద్వారా చర్యలు ఉపయోగించండి. Delete ఎరుపు రంగులో ఉంటుంది, నిర్ధారణ తర్వాత మాత్రమే జరుగుతుంది. చెల్లింపు వంటి ప్రధాన single action, చదవడానికి మాత్రమే ఉన్న లింకులు మరియు form fields యథాతథంగా కనిపిస్తాయి.
- మునుపటి UI-only releaseలో కొత్త migration లేదు (69). ఇప్పుడు campus growth migrationతో మొత్తం 70. Database backup తీసుకొని stagingలో పరీక్షించిన తర్వాత మాత్రమే production deploy చేయండి.

## Campus growth (70 migrations)
- Admin → College Command Centre: live aggregates, admissions follow-ups, accreditation PDF evidence, development requests, clubs, event check-in, vendors, substitute allocation, exam seat allocation, campus charges, clinic appointments.
- Student → My portfolio & requests: portfolio, scholarship application, internship, clearance request, clubs, event ticket, campus charges, clinic appointment.
- Faculty/HOD → Substitute timetable; Accountant → Campus charges. Admission, Placement, Exam Cell staffకి వాళ్ళ workspace grant ఉంటేనే కొత్త screen కనిపిస్తుంది.
- Wallet enable చేసి existing canteen top-up ఉపయోగించండి. Printing charge లేదా library fineకి student వివరాలు చూసి confirm చేేయాలి. Scholarship application verification వల్ల automatic fee credit రాదు; existing scholarship receipt మాడ్యూల్ వాడాలి.
- Evidence PDF verify చేయడానికి రెండో college admin అవసరం. Event QR code ఒక్కసారి మాత్రమే ఉపయోగించవచ్చు. Clinicలో clinical details store చేయవద్దు.
- 70 migrations backup/stagingలో verify చేసిన తర్వాత backend deploy చేయండి; /api/health లో applied=expected=70 మరియు current=true చూసి frontend deploy చేయండి. Live SMS, payments, storage, actual mobile devices పరీక్షించాలి.
