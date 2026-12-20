const TYPES = ['Diploma', 'BTech', 'MTech', 'MBA', 'Degree', 'Other'];
function programWhere(where, req, relation = 'branch') {
  const type = req.query?.programType;
  if (!type) return where;
  if (!TYPES.includes(type)) throw Object.assign(new Error('Choose a supported program type'), { statusCode: 400 });
  let filter = { programType: type };
  for (const part of relation.split('.').filter(Boolean).reverse()) filter = { [part]: filter };
  return { AND: [where, filter] };
}
module.exports = { programWhere, TYPES };
