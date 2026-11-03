"use client";
import {useEffect,useMemo,useState,type CSSProperties,type FormEvent} from "react";
import type {User} from "@supabase/supabase-js";
import {getSupabaseBrowserClient} from "@/lib/supabase-browser";
import {completeXedruoIdentity} from "@/lib/xedruo-identity";

type Country={country_code:string;calling_code:string};
type Identity={xedruo_id:string;country_code:string;phone_e164:string|null;phone_verified_at:string|null}|null;
const regionNames = new Intl.DisplayNames(["en"],{type:"region"});
function countryName(code:string){return regionNames.of(code.trim().toUpperCase())||code.trim().toUpperCase();}
function countryFlag(code:string){return [...code.trim().toUpperCase()].map(ch=>String.fromCodePoint(127397+ch.charCodeAt(0))).join("");}
export default function XedruoIdentityGate(){
 const [user,setUser]=useState<User|null>(null),[identity,setIdentity]=useState<Identity>(null),[countries,setCountries]=useState<Country[]>([]);
 const [country,setCountry]=useState(""),[countrySearch,setCountrySearch]=useState(""),[phone,setPhone]=useState(""),[pendingPhone,setPendingPhone]=useState(""),[otp,setOtp]=useState(""),[step,setStep]=useState<"phone"|"otp">("phone"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[googleMissing,setGoogleMissing]=useState(false),[complete,setComplete]=useState(false),[checking,setChecking]=useState(true);
 const load=async()=>{
  const supabase=getSupabaseBrowserClient();setChecking(true);setError("");
  try{
   const {data:{user:current},error:userError}=await supabase.auth.getUser();if(userError)throw userError;
   setUser(current||null);if(!current){setComplete(false);setIdentity(null);setGoogleMissing(false);return;}
   const hasGoogle=(current.identities||[]).some(x=>x.provider==="google");
   setGoogleMissing(!hasGoogle);if(!hasGoogle){setComplete(false);return;}
   const [{data:existing,error:identityError},{data:rows,error:countryError}]=await Promise.all([
    supabase.from("xedruo_identity").select("xedruo_id,country_code,phone_e164,phone_verified_at").eq("user_id",current.id).maybeSingle(),
    supabase.from("xedruo_country_calling_codes").select("country_code,calling_code").order("country_code")
   ]);
   if(identityError)throw identityError;if(countryError)throw countryError;
   setIdentity(existing||null);setCountries(rows||[]);
   const code=String(existing?.country_code||"").trim();if(code)setCountry(code);
   const dial=String((rows||[]).find((x:Country)=>x.country_code.trim()===code)?.calling_code||"").trim();
   const stored=String(existing?.phone_e164||"");setPhone(dial&&stored.startsWith(dial)?stored.slice(dial.length):stored);
   if(existing?.xedruo_id&&existing?.phone_e164&&existing?.phone_verified_at){
    const {error:profileError}=await supabase.rpc("ensure_xedruo_company_profile",{p_company_slug:"xedrion-ai",p_display_name:current.user_metadata?.full_name||current.user_metadata?.name||current.email||null});
    if(profileError)throw profileError;setComplete(true);
   }else setComplete(false);
  }catch(e:unknown){setError(e instanceof Error?e.message:"Could not check your Xedruo identity.");}
  finally{setChecking(false);}
 };
 useEffect(()=>{void load();const supabase=getSupabaseBrowserClient();const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{void load();});return()=>subscription.unsubscribe();},[]);
 const filteredCountries=useMemo(()=>{
  const q=countrySearch.trim().toLowerCase();
  return countries.filter(c=>!q||countryName(c.country_code).toLowerCase().includes(q)||c.country_code.toLowerCase().includes(q)||c.calling_code.includes(q)).sort((a,b)=>countryName(a.country_code).localeCompare(countryName(b.country_code)));
 },[countries,countrySearch]);
 const selectedCountry=countries.find(c=>c.country_code.trim()===country);
 const callingCode=selectedCountry?.calling_code.trim()||"";
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");
  try{
   const selected=identity?.country_code?.trim()||country;const row=countries.find(x=>x.country_code.trim()===selected);
   if(!row)throw new Error("Select your issuing country.");
   let digits=phone.replace(/\D/g,"");const dialDigits=row.calling_code.replace(/\D/g,"");
   if(dialDigits&&digits.startsWith(dialDigits))digits=digits.slice(dialDigits.length);digits=digits.replace(/^0/,"");
   if(digits.length<6||digits.length>13)throw new Error("Enter a valid phone number for the selected country.");
   const e164=row.calling_code+digits;
   await completeXedruoIdentity({supabase:getSupabaseBrowserClient(),companySlug:"xedrion-ai",countryCode:selected,phoneE164:e164,callingCode:row.calling_code,displayName:user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email});
   const {error:smsError}=await getSupabaseBrowserClient().auth.updateUser({phone:e164});if(smsError)throw smsError;
   setPendingPhone(e164);setOtp("");setStep("otp");
  }catch(e:unknown){setError(e instanceof Error?e.message:"Could not save your Xedruo identity.");}
  finally{setBusy(false);}
 }
 async function verifyPhone(){
 if(otp.length!==6){setError("Enter the 6-digit verification code.");return;}
 setBusy(true);setError("");
 try{
  const supabase=getSupabaseBrowserClient();
  const {error:verifyError}=await supabase.auth.verifyOtp({phone:pendingPhone,token:otp,type:"phone_change"});
  if(verifyError)throw verifyError;
  const row=countries.find(x=>x.country_code.trim()===(identity?.country_code?.trim()||country));
  if(!row)throw new Error("Your issuing country could not be loaded.");
  await completeXedruoIdentity({supabase,companySlug:"xedrion-ai",countryCode:row.country_code.trim(),phoneE164:pendingPhone,callingCode:row.calling_code,displayName:user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email});
  await load();
 }catch(e:unknown){setError(e instanceof Error?e.message:"Phone verification failed.");}
 finally{setBusy(false);}
}
if(!user||complete||checking)return null;
 const supabase=getSupabaseBrowserClient();
 const switchGoogle=async()=>{setBusy(true);setError("");try{const {error}=await supabase.auth.linkIdentity({provider:"google",options:{redirectTo:window.location.href,queryParams:{prompt:"select_account"}}});if(error)throw error;}catch(e:unknown){setError(e instanceof Error?e.message:"Google account connection failed.");setBusy(false);}};
 const shell:CSSProperties={position:"fixed",inset:0,zIndex:99999,background:"rgba(4,9,20,.92)",display:"grid",placeItems:"center",padding:20,overflowY:"auto"};
 const panel:CSSProperties={width:"min(100%,520px)",background:"#101827",color:"#fff",border:"1px solid #344256",borderRadius:20,padding:24,boxShadow:"0 24px 80px rgba(0,0,0,.45)"};
 const field:CSSProperties={width:"100%",padding:"12px 14px",marginTop:8,borderRadius:10,border:"1px solid #45546b",background:"#0b1220",color:"#fff",boxSizing:"border-box"};
 const label:CSSProperties={fontSize:13,fontWeight:700,display:"block"};
if(step==="otp")return <div style={shell}><section style={panel}><h2 style={{fontSize:24,fontWeight:800}}>Verify your phone number</h2><p style={{color:"#aab7ca",marginTop:8}}>Enter the 6-digit SMS code sent to {pendingPhone}.</p>{error&&<p role="alert" style={{marginTop:12,color:"#ffd5dc"}}>{error}</p>}<input inputMode="numeric" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="000000" style={{...field,textAlign:"center",fontSize:20,letterSpacing:8}}/><button disabled={busy||otp.length!==6} onClick={verifyPhone} style={{...field,background:"#2563eb",border:0,fontWeight:800,cursor:"pointer"}}>{busy?"Verifying…":"Verify and continue"}</button></section></div>;

 return <div style={shell}><section style={panel}>
  <div style={{fontSize:11,letterSpacing:2,textTransform:"uppercase",color:"#91b9ff",fontWeight:800}}>Unified Xedruo identity</div>
  <h2 style={{fontSize:25,fontWeight:800,margin:"12px 0 8px"}}>{googleMissing?"Connect Google to Xedruo":"Complete your Xedruo ID"}</h2>
  <p style={{color:"#aab7ca",fontSize:14,lineHeight:1.6,marginTop:0}}>{googleMissing?"Your Xedruo account uses Google sign-in together with your phone number.":"Your Google account is connected. Confirm your country and phone number to activate Xedrion AI. Your Xedruo ID works across the ecosystem."}</p>
  {identity?.xedruo_id&&<div style={{marginTop:16,padding:14,borderRadius:12,background:"#1a2638"}}><small style={{color:"#aab7ca"}}>Your Xedruo ID</small><div style={{fontSize:18,fontWeight:800,marginTop:4}}>{identity.xedruo_id}</div></div>}
  {error&&<p role="alert" style={{marginTop:14,padding:12,borderRadius:10,background:"#4a1f2a",color:"#ffd5dc",fontSize:13}}>{error}</p>}
  {googleMissing?<button disabled={busy} onClick={switchGoogle} style={{...field,marginTop:20,background:"#2563eb",border:0,fontWeight:800,cursor:"pointer"}}>{busy?"Connecting…":"Continue with Google"}</button>:
  <form onSubmit={submit} style={{marginTop:20,display:"grid",gap:14}}>
   <div><label htmlFor="xedruo-country-search" style={label}>Country selection</label><input id="xedruo-country-search" type="search" value={countrySearch} onChange={e=>setCountrySearch(e.target.value)} placeholder="Search country by name…" style={field} disabled={Boolean(identity?.country_code)}/><select aria-label="Select country" required disabled={Boolean(identity?.country_code)} value={country} onChange={e=>setCountry(e.target.value)} style={{...field,cursor:"pointer"}}><option value="">Select your country</option>{filteredCountries.map(c=><option key={c.country_code} value={c.country_code.trim()}>{countryFlag(c.country_code)} {countryName(c.country_code)} ({c.country_code.trim()})</option>)}</select></div>
   <div><label htmlFor="xedruo-calling-code" style={label}>Country calling code</label><input id="xedruo-calling-code" readOnly value={callingCode} placeholder="Selected automatically from country" style={{...field,background:"#172235",color:"#dce7f7"}}/></div>
   <div><label htmlFor="xedruo-phone" style={label}>Phone number</label><input id="xedruo-phone" required type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={e=>setPhone(e.target.value.replace(/[^0-9\s()-]/g,""))} placeholder="Enter phone number without country code" style={field}/><small style={{display:"block",marginTop:6,color:"#aab7ca"}}>Enter your local phone number. The selected country calling code is stored separately and added automatically.</small></div>
   <button disabled={busy||!countries.length||!country||!phone.trim()} style={{...field,background:"#2563eb",border:0,fontWeight:800,cursor:"pointer",opacity:busy?0.7:1}}>{busy?"Saving your identity…":"Save and continue"}</button>
  </form>}
 </section></div>;
}
