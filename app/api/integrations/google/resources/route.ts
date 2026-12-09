import { NextRequest,NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { decryptIntegrationToken,encryptIntegrationToken } from "@/lib/provider-oauth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
async function accessToken(userId:string){
 // const sql=getDb();if(!sql)throw new Error("Integration database is not configured.");
 const sql=getDb();if(!sql)throw new Error("Google Workspace is temporarily unavailable. Please try again later.");
 const rows=await sql`select access_token_encrypted,refresh_token_encrypted,expires_at from xedrion_provider_connections where account_id=${userId} and provider='google' limit 1`;
 const row=rows[0] as {access_token_encrypted:string;refresh_token_encrypted:string|null;expires_at:Date|null}|undefined;
 if(!row)throw new Error("Connect Google Workspace first.");
 if(row.expires_at&&new Date(row.expires_at).getTime()<Date.now()+60000){
  if(!row.refresh_token_encrypted)throw new Error("Google authorization expired. Disconnect and reconnect Google Workspace.");
  const refresh=decryptIntegrationToken(row.refresh_token_encrypted);
  const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID||"",client_secret:process.env.GOOGLE_CLIENT_SECRET||"",refresh_token:refresh,grant_type:"refresh_token"}),signal:AbortSignal.timeout(15000)});
  const data=await response.json() as {access_token?:string;expires_in?:number};
  if(!response.ok||!data.access_token)throw new Error("Google authorization expired. Reconnect Google Workspace.");
  await sql`update xedrion_provider_connections set access_token_encrypted=${encryptIntegrationToken(data.access_token)},expires_at=${new Date(Date.now()+(data.expires_in||3600)*1000)},updated_at=now() where account_id=${userId} and provider='google'`;
  return data.access_token;
 }
 return decryptIntegrationToken(row.access_token_encrypted);
}
async function google(token:string,path:string){
 const response=await fetch("https://www.googleapis.com"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(15000)});
 const data=await response.json().catch(()=>({}));
 // Old: passed Google's raw error text to the browser (it can include the Cloud project number and console links).
 // if(!response.ok)throw new Error(typeof data.error?.message==="string"?data.error.message:"Google API request failed.");
 if(!response.ok){
  console.error("Google API request failed ("+response.status+"):",typeof data.error?.message==="string"?data.error.message:"no message");
  throw new Error(response.status===401?"Google authorization expired. Reconnect Google Workspace.":response.status===403?"Google did not allow access to this data. Try disconnecting and reconnecting Google Workspace.":"Google Workspace could not load this right now. Please try again later.");
 }
 return data;
}
export async function GET(request:NextRequest){
 const user=await verifyUser(request);if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 try{
  const token=await accessToken(user.userId),kind=request.nextUrl.searchParams.get("kind")||"drive";
  if(kind==="drive"||kind==="docs"){
   const mime=kind==="docs"?" and mimeType='application/vnd.google-apps.document'":"";
   const q=encodeURIComponent("trashed=false"+mime);
   const data=await google(token,`/drive/v3/files?pageSize=20&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q=${q}`);
   return NextResponse.json({kind,items:data.files||[]});
  }
  if(kind==="gmail"){
   const data=await google(token,"/gmail/v1/users/me/messages?maxResults=15");
   const ids=(data.messages||[]) as {id:string}[];
   const messages=await Promise.all(ids.slice(0,15).map(async item=>{
    const message=await google(token,`/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
    const headers=(message.payload?.headers||[]) as {name:string;value:string}[];
    return {id:message.id,threadId:message.threadId,snippet:message.snippet,from:headers.find(h=>h.name.toLowerCase()==="from")?.value||"",subject:headers.find(h=>h.name.toLowerCase()==="subject")?.value||"",date:headers.find(h=>h.name.toLowerCase()==="date")?.value||""};
   }));
   return NextResponse.json({kind,items:messages});
  }
  if(kind==="calendar"){
   const data=await google(token,"/calendar/v3/calendars/primary/events?maxResults=20&orderBy=startTime&singleEvents=true&timeMin="+encodeURIComponent(new Date().toISOString()));
   return NextResponse.json({kind,items:(data.items||[]).map((event:Record<string,unknown>)=>({id:event.id,summary:event.summary,description:event.description,start:event.start,end:event.end,htmlLink:event.htmlLink,status:event.status}))});
  }
  return NextResponse.json({error:"Choose drive, docs, gmail or calendar."},{status:400});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Google Workspace request failed."},{status:400});}
}
