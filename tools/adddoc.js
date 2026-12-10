// Locks a document (PDF or image) for the trips app and prints its id.
// Usage (inside tools/): node adddoc.js <file> -> writes ../docs/<id>.enc.json
const {execFileSync}=require('child_process');const fs=require('fs');const path=require('path');const crypto=require('crypto');
const src=process.argv[2];const id=crypto.randomBytes(6).toString('hex');
fs.mkdirSync(path.join('..','docs'),{recursive:true});
execFileSync('node',['seal.js',src,path.join('..','docs',id+'.enc.json')],{stdio:'inherit'});
console.log(id);
