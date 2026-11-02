"use client";
import {useEffect,useState,type CSSProperties,type FormEvent} from "react";
import type {User} from "@supabase/supabase-js";
import {getSupabaseBrowserClient} from "@/lib/supabase-browser";
import {completeXedruoIdentity} from "@/lib/xedruo-identity";

type Country={country_code:string;calling_code:string};
type Identity={xedruo_id:string;country_code:string;phone_e164:string|null}|null;
export default function XedruoIdentityGate(){
 const [user,setUser]=useState<User|null>(null),[identity,setIdentity]=useState<Identity>(null),[countries,setCountries]=useState<Country[]>([]);
 const [country,setCountry]=useState(""),[phone,setPhone]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[googleMissing,setGoogleMissing]=useState(false),[complete,setComplete]=useState(false),[checking,setChecking]=useState(true);
 const load=async()=>{
  const supabase=getSupabaseBrowserClient();setChecking(true);setError("");
  try{
   const {data:{user:current},error:userError}=await supabase.auth.getUser();if(userError)throw userError;
   setUser(current||null);if(!current){setComplete(false);setIdentity(null);setGoogleMissing(false);return;}
   const hasGoogle=(current.identities||[]).some(x=>x.provider==="google");
   setGoogleMissing(!hasGoogle);if(!hasGoogle){setComplete(false);return;}
   const [{data:existing,error:identityError},{data:rows,error:countryError}]=await Promise.all([
    supabase.from("xedruo_identity").select("xedruo_id,country_code,phone_e164").eq("user_id",current.id).maybeSingle(),
    supabase.from("xedruo_country_calling_codes").select("country_code,calling_code").order("country_code")
   ]);
   if(identityError)throw identityError;if(countryError)throw countryError;
   setIdentity(existing||null);setCountries(rows||[]);
   const code=String(existing?.country_code||"").trim();if(code)setCountry(code);
   const dial=String((rows||[]).find((x:Country)=>x.country_code.trim()===code)?.calling_code||"").trim();
   const stored=String(existing?.phone_e164||"");setPhone(dial&&stored.startsWith(dial)?stored.slice(dial.length):stored);
   if(existing?.xedruo_id&&existing?.phone_e164){
    const {error:profileError}=await supabase.rpc("ensure_xedruo_company_profile",{p_company_slug:"xedrion-ai",p_display_name:current.user_metadata?.full_name||current.user_metadata?.name||current.email||null});
    if(profileError)throw profileError;setComplete(true);
   }else setComplete(false);
  }catch(e:unknown){setError(e instanceof Error?e.message:"Could not check your Xedruo identity.");}
  finally{setChecking(false);}
 };
 useEffect(()=>{void load();const supabase=getSupabaseBrowserClient();const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{void load();});return()=>subscription.unsubscribe();},[]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");
  try{
   const selected=identity?.country_code?.trim()||country;const row=countries.find(x=>x.country_code.trim()===selected);
   if(!row)throw new Error("Select your issuing country.");
   let digits=phone.replace(/\D/g,"");const dialDigits=row.calling_code.replace(/\D/g,"");
   if(dialDigits&&digits.startsWith(dialDigits))digits=digits.slice(dialDigits.length);digits=digits.replace(/^0/,"");
   const e164=row.calling_code+digits;
   await completeXedruoIdentity({supabase:getSupabaseBrowserClient(),companySlug:"xedrion-ai",countryCode:selected,phoneE164:e164,callingCode:row.calling_code,displayName:user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email});
   await load();
  }catch(e:unknown){setError(e instanceof Error?e.message:"Could not save your Xedruo identity.");}
  finally{setBusy(false);}
 }
 if(!user||complete||checking)return null;
 const supabase=getSupabaseBrowserClient();
 const switchGoogle=async()=>{setBusy(true);setError("");try{await supabase.auth.signOut({scope:"local"});const {error}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin,queryParams:{prompt:"select_account"}}});if(error)throw error;}catch(e:unknown){setError(e instanceof Error?e.message:"Google sign-in could not start.");setBusy(false);}};
 const shell:CSSProperties={position:"fixed",inset:0,zIndex:99999,background:"rgba(4,9,20,.92)",display:"grid",placeItems:"center",padding:20,overflowY:"auto"};
 const panel:CSSProperties={width:"min(100%,520px)",background:"#101827",color:"#fff",border:"1px solid #344256",borderRadius:20,padding:24,boxShadow:"0 24px 80px rgba(0,0,0,.45)"};
 const field:CSSProperties={width:"100%",padding:"12px 14px",marginTop:8,borderRadius:10,border:"1px solid #45546b",background:"#0b1220",color:"#fff"};
 return <div style={shell}><section style={panel}><div style={{fontSize:11,letterSpacing:2,textTransform:"uppercase",color:"#91b9ff",fontWeight:800}}>Unified Xedruo identity</div><h2 style={{fontSize:25,fontWeight:800,margin:"12px 0 8px"}}>{googleMissing?"Connect Google to Xedruo":"Complete your Xedruo ID"}</h2><p style={{color:"#aab7ca",fontSize:14,lineHeight:1.6}}> {googleMissing?"Your Xedruo account uses Google sign-in together with your phone number.":"Your Google account is connected. Select your issuing country and add your phone number to activate Xedrion AI. Your Xedruo ID works across the ecosystem."}</p>
 {identity?.xedruo_id&&<div style={{marginTop:16,padding:14,borderRadius:12,background:"#1a2638"}}><small style={{color:"#aab7ca"}}>Your Xedruo ID</small><div style={{fontSize:18,fontWeight:800,marginTop:4}}>{identity.xedruo_id}</div></div>}
 {error&&<p role="alert" style={{marginTop:14,padding:12,borderRadius:10,background:"#4a1f2a",color:"#ffd5dc",fontSize:13}}>{error}</p>}
 {googleMissing?<button disabled={busy} onClick={switchGoogle} style={{...field,marginTop:20,background:"#2563eb",border:0,fontWeight:800,cursor:"pointer"}}>{busy?"Connecting…":"Continue with Google"}</button>:
 <form onSubmit={submit} style={{marginTop:20,display:"grid",gap:14}}><label style={{fontSize:13,fontWeight:700}}>Issuing country<select required disabled={Boolean(identity?.country_code)} value={country} onChange={e=>setCountry(e.target.value)} style={field}><option value="">Select country</option>{countries.map(c=><option key={c.country_code} value={c.country_code.trim()}>{c.country_code.trim()} ({c.calling_code})</option>)}</select></label><label style={{fontSize:13,fontWeight:700}}>Phone number<input required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Enter your phone number" style={field}/></label><p style={{fontSize:12,color:"#aab7ca"}}>The country calling code is added automatically. Phone OTP verification can be completed later.</p><button disabled={busy||!countries.length} style={{...field,background:"#2563eb",border:0,fontWeight:800,cursor:"pointer",opacity:busy?0.7:1}}>{busy?"Saving your identity…":"Save and continue"}</button></form>}</section></div>;
}
