const fs=require('fs'),path=require('path'),crypto=require('crypto');
const migrations=()=>fs.readdirSync(path.join(__dirname,'../prisma/migrations'),{withFileTypes:true})
 .filter(e=>e.isDirectory()).map(e=>e.name).sort();
const names=migrations();
const version=require('../package.json').version;
const schemaRevision=crypto.createHash('sha256').update(names.join('\n')).digest('hex').slice(0,12);
async function status(prisma){
 const rows=await prisma.$queryRaw`SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"`;
 const applied=new Set(rows.filter(r=>r.finished_at&&!r.rolled_back_at).map(r=>r.migration_name));
 const failed=rows.some(r=>!r.finished_at&&!r.rolled_back_at);
 return {version,schemaRevision,expected:names.length,applied:names.filter(n=>applied.has(n)).length,
   current:!failed&&names.every(n=>applied.has(n))};
}
module.exports={status,version,schemaRevision};
