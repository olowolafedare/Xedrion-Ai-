import { NextRequest,NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 const user=await verifyUser(request);if(!user)return NextResponse.json({error:"Sign in to view integrations."},{status:401});
 // const sql=getDb();if(!sql)return NextResponse.json({error:"Integration database is not configured."},{status:503});
 const sql=getDb();if(!sql)return NextResponse.json({error:"Integrations are temporarily unavailable. Please try again later."},{status:503});
 const rows=await sql`select provider,provider_user_id,display_name,scopes,updated_at from xedrion_provider_connections where account_id=${user.userId}`;
 return NextResponse.json({connections:rows});
}
