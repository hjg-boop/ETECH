const common=new Set(['password1234','password12345','123456789012','qwerty123456','admin123456','changeme1234','letmein123456']);
module.exports=function validPassword(p){return typeof p==='string'&&p.length>=12&&Buffer.byteLength(p)<=72&&!common.has(p.toLowerCase());};
