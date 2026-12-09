import { NextRequest,NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function DELETE(request:NextRequest,{params}:{params:Promise<{provider:string}>}){
 const user=await verifyUser(request);if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {provider}=await params;if(provider!=="google"&&provider!=="figma")return NextResponse.json({error:"Unsupported integration."},{status:404});
 // const sql=getDb();if(!sql)return NextResponse.json({error:"Integration database is not configured."},{status:503});
 const sql=getDb();if(!sql)return NextResponse.json({error:"Integrations are temporarily unavailable. Please try again later."},{status:503});
 await sql`delete from xedrion_provider_connections where account_id=${user.userId} and provider=${provider}`;
 return NextResponse.json({disconnected:true});
}
