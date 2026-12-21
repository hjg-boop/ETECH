import assert from "node:assert/strict";
import {SIDEBAR_LINKS,isProfileLink,workspaceLinks,STAFF_WORKSPACE_LINKS,CANTEEN_LINKS} from "../src/utils/sidebarLinks.js";
import {tr} from "../src/utils/language.js";

const top={
 admin:["/admin","/admin/students","/admin/faculty","/admin/collect-fees"],
 faculty:["/faculty","/faculty/timetable","/faculty/attendance","/faculty/classes"],
 hod:["/hod","/hod/attendance","/hod/timetable","/hod/students"],
 student:["/student","/student/timetable","/student/attendance","/student/subjects"],
 accountant:["/accountant","/accountant/collect-fees","/accountant/students","/accountant/payment-history"],
 parent:["/parent","/academic-progress","/parent/canteen"],
 staff:["/staff","/staff/requests","/staff/advanced/shift-staff"]
};
for(const [role,links] of Object.entries(SIDEBAR_LINKS)){
 assert.deepEqual(links.slice(0,top[role].length).map(l=>l.to),top[role]);
 assert.equal(links.filter(isProfileLink).length,1);
 assert.ok(isProfileLink(links.at(-1)));
 assert.equal(new Set(links.map(l=>l.to)).size,links.length);
 for(const link of links.filter(l=>l.to==="/staff"))assert.equal(link.end,true);
}
const admin=SIDEBAR_LINKS.admin;
assert.ok(admin.findIndex(l=>l.to==="/admin/onboarding")>admin.findIndex(l=>l.to==="/admin/exams"));
assert.deepEqual(workspaceLinks([],()=>true),[]);
assert.deepEqual(workspaceLinks(["principal","invalid","canteen_staff"],()=>false).map(l=>l.to),["/staff/principal"]);
for(const link of STAFF_WORKSPACE_LINKS){
 assert.deepEqual(workspaceLinks([link.grant],()=>true),[link]);
 assert.notEqual(tr(link.label,"te"),link.label);
}
assert.equal(STAFF_WORKSPACE_LINKS.length,13);
assert.deepEqual(CANTEEN_LINKS.slice(0,2).map(l=>l.to),["/staff/canteen?tab=board","/staff/canteen?tab=counter"]);
console.log("Daily sidebar priorities, profile placement, unique links and 13 workspace grants verified.");
