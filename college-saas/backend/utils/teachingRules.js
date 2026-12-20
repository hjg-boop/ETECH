'use strict';
const GRADE_BANDS = [{ min: 90, grade: 'O', points: 10 }, { min: 80, grade: 'A+', points: 9 }, { min: 70, grade: 'A', points: 8 }, { min: 60, grade: 'B+', points: 7 }, { min: 50, grade: 'B', points: 6 }, { min: 40, grade: 'C', points: 5 }, { min: 0, grade: 'F', points: 0 }];
const gradeFor = (total,maxMarks,policy) => {
 const pct=maxMarks>0?total/maxMarks*100:0;
 if(policy && pct<policy.passPercent) return {min:0,grade:'F',points:0};
 const bands=policy?.bands||GRADE_BANDS;
 return bands.find(b=>pct>=b.min)||bands[bands.length-1];
};
const validDate = (value) => { const v = String(value || ''); const d = new Date(`${v.slice(0, 10)}T00:00:00.000Z`); return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; };
module.exports = { GRADE_BANDS, gradeFor, validDate };
