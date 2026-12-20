import assert from "node:assert/strict";
import {studentCanUse,studentServiceForPath} from "../src/utils/studentEligibility.js";
for (const [profile, hostel, transport] of [
  [{residence:"hosteller",usesCollegeBus:true},true,true],
  [{residence:"day_scholar",usesCollegeBus:false},false,false],
  [{residence:"day_scholar",usesCollegeBus:true},false,true],
  [{residence:"hosteller",usesCollegeBus:false},true,false],
  [{residence:"day_scholar",_count:{hostelOccupancies:1}},true,false],
  [null,false,false],
]) {assert.equal(studentCanUse(profile,studentServiceForPath("/student/hostel")),hostel);assert.equal(studentCanUse(profile,studentServiceForPath("/student/bus")),transport);}
console.log("Student eligibility visibility checks passed (6 profiles).");
