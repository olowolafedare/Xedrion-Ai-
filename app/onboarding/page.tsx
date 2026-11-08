"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient, getXedruoAuth } from "@/lib/supabase-browser";

// Country list and calling codes come from the shared Xedruo database (no local data file).
type CountryRow = { country_code: string; calling_code: string };
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
function countryName(code: string) {
  try { return regionNames.of(code.trim().toUpperCase()) || code.trim(); } catch { return code.trim(); }
}

export default function XedruoIdentityOnboarding() {
  const router = useRouter();
  const [country, setCountry] = useState("");
  const [search, setSearch] = useState("");
  const [phone, setPhone] = useState("");
  const [legalName, setLegalName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [issuedId, setIssuedId] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const [rows, setRows] = useState<CountryRow[]>([]);
  const COUNTRIES = useMemo(
    () => rows.map((r) => ({ code: r.country_code.trim(), name: countryName(r.country_code) })).sort((a, b) => a.name.localeCompare(b.name)),
    [rows],
  );
  const DIAL_CODES = useMemo(
    () => Object.fromEntries(rows.map((r) => [r.country_code.trim(), r.calling_code.trim()])) as Record<string, string>,
    [rows],
  );
  const dialCode = DIAL_CODES[country] || "";
  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? COUNTRIES.filter((item) => item.name.toLowerCase().includes(q) || item.code.toLowerCase() === q) : COUNTRIES;
  }, [COUNTRIES, search]);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!session?.user) {
          router.replace("/");
          return;
        }
        const { data, error: identityError } = await supabase
          .from("xedruo_identity")
          .select("xedruo_id,country_code,phone_e164,legal_name,phone_verified_at")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (identityError) throw identityError;
        const { data: codeRows, error: codesError } = await supabase
          .from("xedruo_country_calling_codes")
          .select("country_code,calling_code")
          .order("country_code");
        if (codesError) throw codesError;
        const loaded = (codeRows || []) as CountryRow[];
        if (active) setRows(loaded);
        const dial: Record<string, string> = Object.fromEntries(loaded.map((r) => [r.country_code.trim(), r.calling_code.trim()]));
        // Only skip onboarding when the phone is actually verified (matches the gateway's rule).
        const authDigits = String(session.user.phone ?? "").replace(/\D/g, "");
        const phoneVerified = Boolean(session.user.phone_confirmed_at) && authDigits !== "" &&
          authDigits === String(data?.phone_e164 ?? "").replace(/\D/g, "") && Boolean(data?.phone_verified_at);
        if (data?.xedruo_id && data?.phone_e164 && data?.legal_name && phoneVerified) {
          router.replace("/");
          return;
        }
        if (active && data?.country_code) setCountry(String(data.country_code).trim());
        if (active && data?.legal_name) setLegalName(data.legal_name);
        if (active && data?.phone_e164) {
          const code = dial[String(data.country_code).trim()] || "";
          setPhone(data.phone_e164.startsWith(code) ? data.phone_e164.slice(code.length) : data.phone_e164.replace(/^\+\d+/, ""));
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Could not check your Xedruo identity.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void check();
    return () => { active = false; };
  }, [router]);

  const validate = (): string | null => {
    const local = phone.replace(/\D/g, "").replace(/^0/, "");
    const phoneE164 = dialCode + local;
    if (!legalName.trim() || legalName.trim().length < 3) { setError("Enter your full legal name."); return null; }
    if (!country || !dialCode) { setError("Select your issuing country."); return null; }
    if (!/^\+[1-9][0-9]{7,14}$/.test(phoneE164)) { setError("Enter a valid phone number for the selected country."); return null; }
    return phoneE164;
  };

  const finish = async (phoneE164: string) => {
    // The shared gateway validates, issues the Xedruo ID and grants access for xedrion-ai.
    const access = await getXedruoAuth().onboard({ countryCode: country, phoneE164, legalName: legalName.trim() });
    const issued = access.identity?.xedruo_id;
    if (access.status !== "granted" || !issued) throw new Error("Your shared Xedruo identity could not be confirmed.");
    setIssuedId(issued);
    router.replace("/");
  };

  const submit = async () => {
    setError("");
    setInfo("");
    const phoneE164 = validate();
    if (!phoneE164) return;
    setSaving(true);
    try {
      const auth = getXedruoAuth();
      if (!(await auth.isPhoneVerified(phoneE164))) {
        if (!codeSent) {
          await auth.sendPhoneCode(phoneE164);
          setCodeSent(true);
          setCooldown(60);
          setInfo("We sent a verification code by SMS. Enter it below.");
          return;
        }
        if (!code.trim()) { setError("Enter the code we sent you."); return; }
        await auth.verifyPhoneCode(phoneE164, code);
      }
      await finish(phoneE164);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your Xedruo identity.");
    } finally {
      setSaving(false);
    }
  };

  const resend = async () => {
    setError("");
    setInfo("");
    const phoneE164 = validate();
    if (!phoneE164) return;
    setSaving(true);
    try {
      await getXedruoAuth().sendPhoneCode(phoneE164);
      setCooldown(60);
      setInfo("A new code was sent.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the code.");
    } finally {
      setSaving(false);
    }
  };

  const changeNumber = () => { setCodeSent(false); setCode(""); setInfo(""); setError(""); };

  if (loading) return <main style={styles.page}><p>Loading your Xedruo identity…</p></main>;

  return (
    <main style={styles.page}>
      <section style={styles.panel}>
        <div style={styles.brand}>XEDRION AI</div>
        <div style={styles.eyebrow}>ONE XEDRUO ACCOUNT</div>
        <h1 style={styles.heading}>Complete your Xedruo identity</h1>
        <p style={styles.copy}>Choose your issuing country and add your phone number. Your shared Xedruo ID works across connected Xedruo companies.</p>

        <label style={styles.label} htmlFor="legal-name">Full legal name</label>
        <input id="legal-name" style={styles.input} value={legalName} onChange={(e) => setLegalName(e.target.value)} autoComplete="name" placeholder="Enter your full legal name" />

        <label style={styles.label} htmlFor="country-search">Find your country</label>
        <input id="country-search" style={styles.input} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search countries" />
        <label style={styles.label} htmlFor="country">Issuing country</label>
        <select id="country" style={styles.input} value={country} disabled={codeSent} onChange={(e) => { setCountry(e.target.value); setPhone(""); }}>
          <option value="">Select your country</option>
          {filteredCountries.map((item) => <option key={item.code} value={item.code}>{item.name} ({item.code})</option>)}
        </select>

        <label style={styles.label} htmlFor="dial-code">Country calling code</label>
        <input id="dial-code" style={styles.input} value={dialCode} readOnly placeholder="Select a country first" />
        <label style={styles.label} htmlFor="phone">Phone number</label>
        <input id="phone" style={styles.input} disabled={codeSent} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").replace(/^0/, ""))} inputMode="numeric" autoComplete="tel-national" placeholder="Enter your number without country code" />

        <p style={styles.note}>Google remains your account authentication. Your country determines your Xedruo ID prefix. Your phone number is verified with a one-time SMS code.</p>
        {codeSent ? (
          <>
            <label style={styles.label} htmlFor="code">Verification code</label>
            <input id="code" style={styles.input} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" placeholder="Enter the code from the SMS" />
            <p style={styles.copy}>
              <button type="button" style={styles.link} disabled={saving || cooldown > 0} onClick={() => void resend()}>{cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}</button>
              {" · "}
              <button type="button" style={styles.link} disabled={saving} onClick={changeNumber}>Change number</button>
            </p>
          </>
        ) : null}
        {info ? <p style={styles.success}>{info}</p> : null}
        {error ? <p role="alert" style={styles.error}>{error}</p> : null}
        {issuedId ? <p style={styles.success}>Your Xedruo ID: {issuedId}</p> : null}
        <button type="button" style={{ ...styles.button, opacity: saving || !country || !phone.trim() ? 0.55 : 1 }} disabled={saving || !legalName.trim() || !country || !phone.trim()} onClick={() => void submit()}>
          {saving ? "Please wait…" : codeSent ? "Verify & continue" : "Send verification code"}
        </button>
      </section>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", padding: 24, fontFamily: "Arial, sans-serif" },
  panel: { width: "100%", maxWidth: 480, background: "#292929", border: "1px solid #414141", borderRadius: 18, padding: 28, boxSizing: "border-box" },
  brand: { fontWeight: 900, letterSpacing: 2, fontSize: 13, marginBottom: 28 },
  eyebrow: { color: "#a78bfa", fontSize: 11, fontWeight: 800, letterSpacing: 1.8 },
  heading: { fontSize: 28, lineHeight: 1.2, margin: "10px 0" },
  copy: { color: "#c4c4c4", fontSize: 14, lineHeight: 1.6, marginBottom: 22 },
  label: { display: "block", fontSize: 13, fontWeight: 700, margin: "14px 0 7px" },
  input: { width: "100%", boxSizing: "border-box", padding: "13px 14px", borderRadius: 9, border: "1px solid #4a4a4a", background: "#1f1f1f", color: "#fff", fontSize: 15 },
  note: { color: "#b9b9b9", fontSize: 13, lineHeight: 1.6, background: "#222", border: "1px solid #444", borderRadius: 9, padding: 12, marginTop: 18 },
  error: { color: "#ff9898", fontSize: 13, lineHeight: 1.5 },
  success: { color: "#a7f3d0", fontSize: 14, fontWeight: 700 },
  link: { background: "none", border: 0, padding: 0, color: "#a78bfa", fontSize: 13, cursor: "pointer", textDecoration: "underline" },
  button: { width: "100%", border: 0, borderRadius: 999, padding: "14px 18px", background: "#7c3aed", color: "#fff", fontWeight: 800, fontSize: 15, marginTop: 18, cursor: "pointer" },
};
