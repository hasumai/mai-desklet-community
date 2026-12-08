'use strict';
const {scrypt,randomBytes,createCipheriv,createDecipheriv}=require('node:crypto');
const {promisify}=require('node:util');
const derive=promisify(scrypt);
const magic=Buffer.from('MAIBAK01');
const headerLength=magic.length+16+12;
const overhead=headerLength+16;

function encrypted(bytes){return bytes.length>=magic.length&&bytes.subarray(0,magic.length).equals(magic);}
async function keyFor(password,salt){
 if(typeof password!=='string'||!password.length||Buffer.byteLength(password)>1024)throw Error('请输入有效的备份口令');
 return derive(password,salt,32,{N:65536,r:8,p:1,maxmem:96*1024*1024});
}
async function seal(bytes,password){
 const salt=randomBytes(16),iv=randomBytes(12),header=Buffer.concat([magic,salt,iv]);
 const key=await keyFor(password,salt);
 try{
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(header);
  return Buffer.concat([header,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);
 }finally{key.fill(0);}
}
async function unseal(bytes,password){
 if(!encrypted(bytes)||bytes.length<=overhead)throw Error('加密备份不完整');
 const key=await keyFor(password,bytes.subarray(8,24));
 try{
  const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(24,36));
  decipher.setAAD(bytes.subarray(0,headerLength));decipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([decipher.update(bytes.subarray(headerLength,-16)),decipher.final()]);
 }catch{throw Error('口令错误或备份已损坏');}finally{key.fill(0);}
}
module.exports={encrypted,seal,unseal,overhead};
