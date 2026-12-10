// One-off: makes the app's key pair. The public key is used to lock new data;
// the private key is stored in the repo only after being locked with the shared passcode.
const {webcrypto:c}=require('crypto');const fs=require('fs');
const b64=b=>Buffer.from(b).toString('base64');
(async()=>{
  const pass=process.argv[2];if(!pass)throw new Error('passcode needed');
  const kp=await c.subtle.generateKey({name:'RSA-OAEP',modulusLength:3072,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['encrypt','decrypt']);
  const pub=await c.subtle.exportKey('jwk',kp.publicKey);
  const priv=await c.subtle.exportKey('pkcs8',kp.privateKey);
  const salt=c.getRandomValues(new Uint8Array(16)),iv=c.getRandomValues(new Uint8Array(12)),iter=310000;
  const base=await c.subtle.importKey('raw',new TextEncoder().encode(pass.trim().toLowerCase()),'PBKDF2',false,['deriveKey']);
  const k=await c.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt']);
  const ct=await c.subtle.encrypt({name:'AES-GCM',iv},k,priv);
  fs.writeFileSync('pub.jwk.json',JSON.stringify(pub));
  fs.writeFileSync('keybox.json',JSON.stringify({v:1,kdf:'PBKDF2-SHA256',iter,salt:b64(salt),iv:b64(iv),key:b64(ct)}));
  console.log('keys made');
})();
