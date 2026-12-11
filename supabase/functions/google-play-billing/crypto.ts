import {HASH,object,PACKAGE,TOKEN} from "./policy.ts";
export type Envelope={keyId:string;nonce:string;ciphertext:string};
const KEY_ID=/^[A-Za-z0-9._-]{1,64}$/;
const toBase64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes));
const fromBase64=(v:string)=>{if(!/^[A-Za-z0-9+/]+={0,2}$/.test(v))throw Error("invalid_envelope");const b=Uint8Array.from(atob(v),x=>x.charCodeAt(0));if(toBase64(b)!==v)throw Error("invalid_envelope");return b;};
export function createVault(raw:string|undefined,bindingSecret:string){
 let value:any;try{value=JSON.parse(raw??"{}");}catch{return null;}
 if(!object(value)||!KEY_ID.test(value.active??"")||!object(value.keys)||Object.keys(value.keys).length<1||Object.keys(value.keys).length>4)return null;
 for(const [id,key] of Object.entries(value.keys))if(!KEY_ID.test(id)||typeof key!=="string"||!HASH.test(key)||key===bindingSecret)return null;
 if(!Object.hasOwn(value.keys,value.active))return null;
 const keys=new Map<string,Promise<CryptoKey>>();
 function keyFor(id:string){if(!Object.hasOwn(value.keys,id))throw Error("unknown_encryption_key");if(!keys.has(id))keys.set(id,crypto.subtle.importKey("raw",Uint8Array.from(value.keys[id].match(/../g),(x:string)=>parseInt(x,16)),"AES-GCM",false,["encrypt","decrypt"]));return keys.get(id)!;}
 return Object.freeze({
  async seal(plaintext:string,aad:string):Promise<Envelope>{if(typeof plaintext!=="string"||new TextEncoder().encode(plaintext).length>65536||typeof aad!=="string"||aad.length>2048)throw Error("invalid_encryption_input");const nonce=crypto.getRandomValues(new Uint8Array(12));const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,additionalData:new TextEncoder().encode(aad),tagLength:128},await keyFor(value.active),new TextEncoder().encode(plaintext));return {keyId:value.active,nonce:toBase64(nonce),ciphertext:toBase64(new Uint8Array(cipher))};},
  async open(envelope:unknown,aad:string):Promise<string>{if(!object(envelope)||!KEY_ID.test(envelope.keyId??"")||typeof envelope.nonce!=="string"||typeof envelope.ciphertext!=="string"||envelope.ciphertext.length>90000)throw Error("invalid_envelope");const nonce=fromBase64(envelope.nonce),cipher=fromBase64(envelope.ciphertext);if(nonce.length!==12||cipher.length<16)throw Error("invalid_envelope");const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:nonce,additionalData:new TextEncoder().encode(aad),tagLength:128},await keyFor(envelope.keyId),cipher);return new TextDecoder("utf-8",{fatal:true}).decode(plain);},
 });
}
export const tokenAAD=(hash:string,user:string,product:string,mode:string)=>["vq-play-token-v1",PACKAGE,hash,user,product,mode].join("\n");
export const notificationAAD=(subscription:string,id:string)=>["vq-play-rtdn-v1",PACKAGE,subscription,id].join("\n");
export function assertToken(v:string):string{if(!TOKEN.test(v))throw Error("invalid_decrypted_token");return v;}
