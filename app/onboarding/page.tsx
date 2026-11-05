"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { COUNTRIES, DIAL_CODES } from "@/mobile/data/countries";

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

  const dialCode = DIAL_CODES[country] || "";
  const selected = COUNTRIES.find((item) => item.code === country);
  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? COUNTRIES.filter((item) => item.name.toLowerCase().includes(q) || item.code.toLowerCase() === q) : COUNTRIES;
  }, [search]);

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
          .select("xedruo_id,country_code,phone_e164,legal_name")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (identityError) throw identityError;
        if (data?.xedruo_id && data?.phone_e164 && data?.legal_name) {
          router.replace("/");
          return;
        }
        if (active && data?.country_code) setCountry(data.country_code);
        if (active && data?.legal_name) setLegalName(data.legal_name);
        if (active && data?.phone_e164) {
          const code = DIAL_CODES[data.country_code] || "";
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

  const save = async () => {
    setError("");
    const local = phone.replace(/\D/g, "").replace(/^0/, "");
    const phoneE164 = dialCode + local;
    if (!legalName.trim() || legalName.trim().length < 3) return setError("Enter your full legal name.");
    if (!country || !dialCode) return setError("Select your issuing country.");
    if (!/^\+[1-9][0-9]{7,14}$/.test(phoneE164)) return setError("Enter a valid phone number for the selected country.");

    setSaving(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session?.user) throw new Error("Your sign-in session expired. Please sign in again.");

      const { data: completed, error: onboardingError } = await supabase.rpc("complete_xedruo_identity_onboarding", {
        p_country_code: country,
        p_phone_e164: phoneE164,
        p_legal_name: legalName.trim(),
        p_company_slug: "xedrion-ai",
      });
      if (onboardingError) throw onboardingError;
      const identity = Array.isArray(completed) ? completed[0] : completed;
      if (!identity?.xedruo_id || !identity?.phone_e164) throw new Error("Your shared Xedruo identity could not be confirmed.");
      setIssuedId(identity.xedruo_id);
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your Xedruo identity.");
    } finally {
      setSaving(false);
    }
  };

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
        <select id="country" style={styles.input} value={country} onChange={(e) => { setCountry(e.target.value); setPhone(""); }}>
          <option value="">Select your country</option>
          {filteredCountries.map((item) => <option key={item.code} value={item.code}>{item.name} ({item.code})</option>)}
        </select>

        <label style={styles.label} htmlFor="dial-code">Country calling code</label>
        <input id="dial-code" style={styles.input} value={dialCode} readOnly placeholder="Select a country first" />
        <label style={styles.label} htmlFor="phone">Phone number</label>
        <input id="phone" style={styles.input} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").replace(/^0/, ""))} inputMode="numeric" autoComplete="tel-national" placeholder="Enter your number without country code" />

        <p style={styles.note}>Google remains your account authentication. Your country determines your Xedruo ID prefix. SMS verification is not required.</p>
        {error ? <p role="alert" style={styles.error}>{error}</p> : null}
        {issuedId ? <p style={styles.success}>Your Xedruo ID: {issuedId}</p> : null}
        <button type="button" style={{ ...styles.button, opacity: saving || !country || !phone.trim() ? 0.55 : 1 }} disabled={saving || !legalName.trim() || !country || !phone.trim()} onClick={() => void save()}>
          {saving ? "Saving…" : "Save phone & continue"}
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
  button: { width: "100%", border: 0, borderRadius: 999, padding: "14px 18px", background: "#7c3aed", color: "#fff", fontWeight: 800, fontSize: 15, marginTop: 18, cursor: "pointer" },
};
