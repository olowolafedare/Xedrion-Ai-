import { NextRequest,NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { encryptIntegrationToken,providerConfig,verifyProviderState,type Provider } from "@/lib/provider-oauth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest,{params}:{params:Promise<{provider:string}>}){
 const {provider:raw}=await params;if(raw!=="google"&&raw!=="figma")return NextResponse.redirect(new URL("/?integration=error",request.url));
 const provider=raw as Provider,url=new URL(request.url),state=url.searchParams.get("state")||"",code=url.searchParams.get("code")||"";
 const cookie=request.cookies.get("xedrion_" + provider + "_oauth_state")?.value||"";
 const finish=(status:string)=>{const response=NextResponse.redirect(new URL("/?integration="+status,request.url));response.cookies.set(("xedrion_" + provider + "_oauth_state"),"",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/api/integrations",maxAge:0});return response;};
 if(url.searchParams.has("error"))return finish("cancelled");
 const user=await verifyUser(request);if(!user||!code||!state)return finish("error");
 try{
  if(!verifyProviderState(cookie,state,user.userId,provider))return finish("error");
  const cfg=providerConfig(provider);
  const tokenUrl=provider==="google"?"https://oauth2.googleapis.com/token":"https://api.figma.com/v1/oauth/token";
  const tokenHeaders:Record<string,string>={"Content-Type":"application/x-www-form-urlencoded","Accept":"application/json"};
  const tokenBody=new URLSearchParams({redirect_uri:cfg.callbackUrl,code,grant_type:"authorization_code"});
  if(provider==="figma") tokenHeaders.Authorization="Basic "+Buffer.from(cfg.clientId+":"+cfg.clientSecret).toString("base64");
  else { tokenBody.set("client_id",cfg.clientId); tokenBody.set("client_secret",cfg.clientSecret); }
  const tokenResponse=await fetch(tokenUrl,{method:"POST",cache:"no-store",headers:tokenHeaders,body:tokenBody,signal:AbortSignal.timeout(15000)});
  const token=await tokenResponse.json() as {access_token?:string;refresh_token?:string;expires_in?:number;scope?:string;token_type?:string};
  if(!tokenResponse.ok||!token.access_token)throw new Error("Provider token exchange failed.");
  const profileUrl=provider==="google"?"https://www.googleapis.com/oauth2/v2/userinfo":"https://api.figma.com/v1/me";
  const profileResponse=await fetch(profileUrl,{headers:{Authorization:"Bearer "+token.access_token},cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!profileResponse.ok)throw new Error("Could not read provider profile.");
  const profile=await profileResponse.json() as Record<string,unknown>;
  const providerUserId=String(profile.id||profile.sub||profile.email||"");const displayName=String(profile.name||profile.handle||profile.email||"Connected account");
  if(!providerUserId)throw new Error("Provider profile did not include an account identifier.");
  const sql=getDb();if(!sql)throw new Error("Integration database is not configured.");
  await sql`insert into xedrion_provider_connections (account_id,provider,provider_user_id,display_name,access_token_encrypted,refresh_token_encrypted,expires_at,scopes,updated_at)
   values (${user.userId},${provider},${providerUserId},${displayName},${encryptIntegrationToken(token.access_token)},${token.refresh_token?encryptIntegrationToken(token.refresh_token):null},${token.expires_in?new Date(Date.now()+token.expires_in*1000):null},${token.scope||""},now())
   on conflict (account_id,provider) do update set provider_user_id=excluded.provider_user_id,display_name=excluded.display_name,access_token_encrypted=excluded.access_token_encrypted,refresh_token_encrypted=coalesce(excluded.refresh_token_encrypted,xedrion_provider_connections.refresh_token_encrypted),expires_at=excluded.expires_at,scopes=excluded.scopes,updated_at=now()`;
  return finish("connected");
 }catch(error){
  console.error("Integration OAuth callback failed:", {provider,error:error instanceof Error?error.message:"Unknown error"});
  return finish("error");
 }
}
