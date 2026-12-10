// Locks a file for the app: AES-GCM with a fresh key, that key wrapped with the app's public key.
const {webcrypto:c}=require('crypto');const fs=require('fs');
const b64=b=>Buffer.from(b).toString('base64');
(async()=>{
  const [src,dst]=process.argv.slice(2);
  const pub=await c.subtle.importKey('jwk',JSON.parse(fs.readFileSync('pub.jwk.json')),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
  const key=c.getRandomValues(new Uint8Array(32)),iv=c.getRandomValues(new Uint8Array(12));
  const k=await c.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);
  const ct=await c.subtle.encrypt({name:'AES-GCM',iv},k,fs.readFileSync(src));
  const wk=await c.subtle.encrypt({name:'RSA-OAEP'},pub,key);
  fs.writeFileSync(dst,JSON.stringify({v:1,wk:b64(wk),iv:b64(iv),ct:b64(ct)}));
  console.log('sealed',src,'->',dst);
})();
