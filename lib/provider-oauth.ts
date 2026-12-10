import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type Provider = "google" | "figma";
// User-facing message for server setup problems; the specific cause is logged server-side only.
const UNAVAILABLE = "This integration is temporarily unavailable. Please try again later.";
const REQUIRED: Record<Provider, {id:string;secret:string;callback:string}> = {
  google: { id:"GOOGLE_CLIENT_ID", secret:"GOOGLE_CLIENT_SECRET", callback:"GOOGLE_OAUTH_CALLBACK_URL" },
  figma: { id:"FIGMA_CLIENT_ID", secret:"FIGMA_CLIENT_SECRET", callback:"FIGMA_OAUTH_CALLBACK_URL" },
};
export function providerConfig(provider: Provider) {
  const names=REQUIRED[provider];
  // const read=(key:string)=>{const v=process.env[key];if(!v)throw new Error(key+" is not configured.");return v;};
  const read=(key:string)=>{const v=process.env[key];if(!v){console.error(key+" is not configured.");throw new Error(UNAVAILABLE);}return v;};
  const origin = process.env.XEDRION_APP_ORIGIN || "https://xedrion-ai.xedruo.com";
  const callbackUrl = process.env[names.callback] || new URL("/api/integrations/" + provider + "/oauth/callback", origin).toString();
  return {clientId:read(names.id),clientSecret:read(names.secret),callbackUrl};
}
// function secret(name:string){const v=process.env[name];if(!v)throw new Error(name+" is not configured.");return v;}
function secret(name:string){const v=process.env[name];if(!v){console.error(name+" is not configured.");throw new Error(UNAVAILABLE);}return v;}
export function signProviderState(state:string,accountId:string,provider:Provider,expires:number){
 const payload=[state,accountId,provider,String(expires)].join(".");
 return payload+"."+createHmac("sha256",secret("XEDRION_INTEGRATION_STATE_SECRET")).update(payload).digest("base64url");
}
export function verifyProviderState(value:string,state:string,accountId:string,provider:Provider){
 const p=value.split(".");if(p.length!==5)return false;
 const [s,a,pr,e,sig]=p;const payload=[s,a,pr,e].join(".");
 const expected=createHmac("sha256",secret("XEDRION_INTEGRATION_STATE_SECRET")).update(payload).digest();
 const actual=Buffer.from(sig,"base64url");
 return s===state&&a===accountId&&pr===provider&&Number(e)>Math.floor(Date.now()/1000)&&actual.length===expected.length&&timingSafeEqual(actual,expected);
}
// function key(){const k=Buffer.from(secret("XEDRION_INTEGRATION_ENCRYPTION_KEY"),"base64");if(k.length!==32)throw new Error("XEDRION_INTEGRATION_ENCRYPTION_KEY must be base64-encoded 32 random bytes.");return k;}
function key(){const k=Buffer.from(secret("XEDRION_INTEGRATION_ENCRYPTION_KEY"),"base64");if(k.length!==32){console.error("XEDRION_INTEGRATION_ENCRYPTION_KEY must be base64-encoded 32 random bytes.");throw new Error(UNAVAILABLE);}return k;}
export function encryptIntegrationToken(value:string){
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key(),iv);
 const encrypted=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);
 return [iv.toString("base64"),cipher.getAuthTag().toString("base64"),encrypted.toString("base64")].join(".");
}
export function decryptIntegrationToken(value:string){
 const [iv,tag,data]=value.split(".");if(!iv||!tag||!data)throw new Error("Stored integration token is invalid.");
 const decipher=createDecipheriv("aes-256-gcm",key(),Buffer.from(iv,"base64"));decipher.setAuthTag(Buffer.from(tag,"base64"));
 return Buffer.concat([decipher.update(Buffer.from(data,"base64")),decipher.final()]).toString("utf8");
}
export function providerScopes(provider:Provider){
 return provider==="google"
 ? ["openid","email","profile","https://www.googleapis.com/auth/drive.readonly","https://www.googleapis.com/auth/documents.readonly","https://www.googleapis.com/auth/gmail.metadata","https://www.googleapis.com/auth/calendar.events.readonly"]
 : ["current_user:read", "file_metadata:read", "file_content:read"];
}
