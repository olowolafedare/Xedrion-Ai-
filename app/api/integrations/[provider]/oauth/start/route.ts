import { randomBytes } from "node:crypto";
import { NextRequest,NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { providerConfig,providerScopes,signProviderState,type Provider } from "@/lib/provider-oauth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest,{params}:{params:Promise<{provider:string}>}){
 const user=await verifyUser(request);if(!user)return NextResponse.json({error:"Sign in to Xedrion first."},{status:401});
 const {provider:raw}=await params;if(raw!=="google"&&raw!=="figma")return NextResponse.json({error:"Unsupported integration."},{status:404});
 const provider=raw as Provider;
 try{
  const config=providerConfig(provider),state=randomBytes(32).toString("base64url"),expires=Math.floor(Date.now()/1000)+600;
  const signed=signProviderState(state,user.userId,provider,expires);
  const target=new URL(provider==="google"?"https://accounts.google.com/o/oauth2/v2/auth":"https://www.figma.com/oauth");
  target.searchParams.set("client_id",config.clientId);target.searchParams.set("redirect_uri",config.callbackUrl);
  target.searchParams.set("response_type","code");target.searchParams.set("scope",providerScopes(provider).join(" "));
  target.searchParams.set("state",state);
  if(provider==="google"){target.searchParams.set("access_type","offline");target.searchParams.set("prompt","consent");}
  const response=NextResponse.redirect(target);
  response.cookies.set(("xedrion_" + provider + "_oauth_state"),signed,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/api/integrations",maxAge:600});
  return response;
 // Old: returned the setup error as raw JSON, which the browser showed as a bare page because this route is opened by full-page navigation.
 // }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"OAuth setup is incomplete."},{status:503});}
 }catch(error){console.error("Integration OAuth start failed:",error instanceof Error?error.message:error);return NextResponse.redirect(new URL("/?integration=unavailable",request.url));}
}
