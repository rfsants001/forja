// Version 1 fixes all work factors. A file cannot choose its own KDF cost.
const format='forja-backup-encrypted-v1';
const utf8=new TextEncoder();
const aad=utf8.encode(format);
function base64(data:Uint8Array){
  const chunks:string[]=[];
  for(let i=0;i<data.length;i+=8192)chunks.push(String.fromCharCode(...data.subarray(i,i+8192)));
  return btoa(chunks.join(''));
}
function decode(value:string){
  return Uint8Array.from(atob(value),c=>c.charCodeAt(0));
}
async function backupKey(password:string,salt:Uint8Array<ArrayBuffer>){
  const key=await crypto.subtle.importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export function protectedFile(json:string){
  try{return JSON.parse(json)?.format===format}catch{return false}
}
export async function lockBackup(json:string,password:string){
  if(password.trim().length<12)throw new Error('PASSWORD_TOO_SHORT');
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await backupKey(password,salt);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,utf8.encode(json));
  return JSON.stringify({format,salt:base64(salt),iv:base64(iv),data:base64(new Uint8Array(data))});
}
export async function unlockBackup(json:string,password:string){
  const file=JSON.parse(json);
  if(file?.format!==format||file.salt?.length!==24||file.iv?.length!==16||typeof file.data!=='string')throw new Error('INVALID_BACKUP');
  const salt=decode(file.salt),iv=decode(file.iv);
  if(salt.length!==16||iv.length!==12)throw new Error('INVALID_BACKUP');
  const key=await backupKey(password,salt);
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},key,decode(file.data));
  return new TextDecoder('utf-8',{fatal:true}).decode(data);
}
