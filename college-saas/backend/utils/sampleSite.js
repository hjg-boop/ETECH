const { sanitizeSite } = require("./siteContent");

// Example website content so a college's public site looks complete on day one.
// It is generic, uses the college's own name, and is meant to be replaced - the admin editor
// shows a "sample content" banner until the admin saves their own version.
const academicYear = (now = new Date()) => {
  const y = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1; // new session starts around June
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
};

const buildSampleSite = (collegeName, now = new Date()) => {
  const name = collegeName || "Our College";
  const ay = academicYear(now);
  const raw = {
    tagline: `Admissions open for ${ay}`,
    heroDescription: `${name} is committed to quality technical education, industry-ready skills and the all-round development of every student.`,
    ticker: [
      `Admissions open for the ${ay} academic year`,
      "Campus placement drives and training programmes - details on the notice board",
      "Class timetables and results are available on the student portal",
      "Fee structure is published on the Fee Details page",
    ],
    slides: [
      { image: "/samples/slide-1.svg", title: `Welcome to ${name}`, caption: "Quality education. Real opportunities." },
      { image: "/samples/slide-2.svg", title: "Learn. Build. Lead.", caption: "Industry-oriented curriculum with hands-on laboratories" },
      { image: "/samples/slide-3.svg", title: `Admissions ${ay}`, caption: "Apply today and begin your journey with us" },
    ],
    aboutHeading: `About ${name}`,
    aboutBody:
      `${name} provides quality education to students from the region and beyond. Since its inception the college has focused on value-based education, academic excellence, professional competency and the holistic development of its students.\n\n` +
      "The institution bridges the gap between academia and industry through a skill-driven curriculum, experiential learning, innovation and strong industry collaboration, preparing students for successful careers.",
    patron: {
      name: "Chairman's Name",
      title: "Chairman",
      message: "Welcome. Our aim is to give every student the knowledge, skills and values to build a successful future.",
    },
    programs: [
      { name: "B.Tech - Computer Science & Engineering", duration: "4 years", intake: "", description: "Programming, data structures, AI and software engineering with hands-on projects." },
      { name: "B.Tech - Electronics & Communication", duration: "4 years", intake: "", description: "Electronics, communication systems and embedded technologies." },
      { name: "B.Tech - Electrical & Electronics", duration: "4 years", intake: "", description: "Power systems, machines and modern electrical technologies." },
      { name: "B.Tech - Mechanical Engineering", duration: "4 years", intake: "", description: "Design, manufacturing and thermal engineering with workshop practice." },
      { name: "B.Tech - Civil Engineering", duration: "4 years", intake: "", description: "Structures, surveying and construction technology." },
    ],
    stats: [
      { value: "10+", label: "Programmes" },
      { value: "100+", label: "Faculty" },
      { value: "1000+", label: "Students" },
      { value: "20+", label: "Years of service" },
    ],
    whyUs: [
      { title: "Experienced Faculty", text: "Qualified, caring teachers who mentor students beyond the classroom." },
      { title: "Industry-ready Curriculum", text: "Skill-based learning with projects, internships and industry exposure." },
      { title: "Modern Labs & Library", text: "Well-equipped laboratories, a rich library and digital learning resources." },
      { title: "Placement Support", text: "Training in aptitude, communication and technical skills, with campus drives." },
      { title: "Safe & Disciplined Campus", text: "A clean, secure and student-friendly environment where parents can be at ease." },
      { title: "Transparent Fees", text: "The complete fee structure is published online - no surprises at admission." },
    ],
    pages: {
      about: {
        title: `About ${name}`,
        intro: `${name} is committed to quality education and the all-round development of its students.`,
        sections: [
          { heading: "Who we are", body: `${name} provides quality education to students from the region and beyond, with a focus on value-based education, academic excellence and professional competency.` },
          { heading: "Our approach", body: "We bridge the gap between classroom and industry through a skill-driven curriculum, hands-on laboratories, projects and strong industry interaction." },
        ],
      },
      academics: {
        title: "Academics",
        intro: "Programmes designed to be industry-relevant and student-centred.",
        sections: [
          { heading: "Programmes offered", body: "Our undergraduate engineering programmes combine strong fundamentals with practical training. See the Programmes section on the home page for the full list and to enquire about admission." },
          { heading: "Teaching and learning", body: "Classes are supported by laboratories, projects, seminars and assignments. Faculty mentor students throughout the programme." },
          { heading: "Examinations and evaluation", body: "Students are assessed through mid examinations, assignments, laboratory work and semester examinations. Results, hall tickets and report cards are available on the student portal." },
        ],
      },
      placements: {
        title: "Placements & Training",
        intro: "Preparing students for successful careers.",
        sections: [
          { heading: "Training and support", body: "The training and placement cell conducts aptitude, communication and technical training, mock interviews and career guidance." },
          { heading: "Campus drives and internships", body: "Companies are invited for campus recruitment drives, and students are encouraged to take up internships and industry projects." },
        ],
      },
      "campus-life": {
        title: "Campus Life",
        intro: "A learning environment where students can grow beyond the classroom.",
        sections: [
          { heading: "Library and learning resources", body: "A library and digital resources support learning and research." },
          { heading: "Clubs, sports and events", body: "Students take part in technical and cultural events, sports and student clubs throughout the year." },
          { heading: "Transport", body: "College buses connect the campus to nearby towns, and parents and students can follow the bus live on the portal." },
        ],
      },
    },
    vision: `To be a leading institution that produces skilled, ethical and innovative graduates.`,
    mission: ["Deliver quality, outcome-based education.", "Strengthen industry-institute collaboration.", "Encourage innovation, research and entrepreneurship."],
  };
  // Same sanitiser the admin editor uses, so what we seed is exactly what could be saved.
  return sanitizeSite(raw).site;
};

module.exports = { buildSampleSite, academicYear };
