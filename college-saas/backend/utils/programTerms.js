function termRange(year,terms=2){return {first:(year-1)*terms+1,last:year*terms};}
function validTerm(year,term,terms=2){
 const r=termRange(year,terms);
 return Number.isInteger(year)&&year>0&&Number.isInteger(term)&&term>=r.first&&term<=r.last;
}
module.exports={termRange,validTerm};
