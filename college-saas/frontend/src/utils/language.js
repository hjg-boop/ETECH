export const TELUGU_UI = {
  Dashboard: "డాష్‌బోర్డ్", Students: "విద్యార్థులు", Faculty: "ఫ్యాకల్టీ", Attendance: "హాజరు", Fees: "ఫీజులు",
  "Fee Records": "ఫీజు రికార్డులు", "Student Fee Records": "విద్యార్థుల ఫీజు రికార్డులు", "Collect Fees": "ఫీజులు వసూలు",
  "Fee Structure": "ఫీజు నిర్మాణం", "Payment History": "చెల్లింపు చరిత్ర", Receipts: "రసీదులు", Results: "ఫలితాలు",
  Exams: "పరీక్షలు", Timetable: "టైమ్‌టేబుల్", Notices: "నోటీసులు", "College Announcements": "కాలేజీ ప్రకటనలు",
  "Student Leave Review": "విద్యార్థి సెలవు సమీక్ష", "Leave & Out-pass": "సెలవు / అవుట్-పాస్", "Leave Review": "సెలవు సమీక్ష",
  "My Children": "నా పిల్లలు", Profile: "ప్రొఫైల్", Logout: "లాగ్ అవుట్", "Fee Concession Approvals": "ఫీజు రాయితీ ఆమోదాలు",
  "Students & studies": "విద్యార్థులు & చదువులు", "Fees & reports": "ఫీజులు & నివేదికలు", "Campus services": "క్యాంపస్ సేవలు",
  "People & staff": "వ్యక్తులు & సిబ్బంది", "College settings": "కాలేజీ సెట్టింగ్స్", "Parent Accounts": "తల్లిదండ్రుల ఖాతాలు",
  "My Mentor": "నా మెంటర్", "Mentors and Lab Duties": "మెంటర్లు & ల్యాబ్ పనులు", "Approval Center": "ఆమోద కేంద్రం",
};
export const tr = (text, language) => language === "te" ? (TELUGU_UI[text] || text) : text;
