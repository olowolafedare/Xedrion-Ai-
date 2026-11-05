import { supabase } from './supabase';

export type XedruoIdentity = {
  xedruo_id: string;
  country_code: string;
  phone_e164: string | null;
  phone_verified_at: string | null;
  status?: string | null;
  kyc_status?: string | null;
  kyc_level?: number | null;
};

export async function getXedruoIdentity(userId: string): Promise<XedruoIdentity | null> {
  const { data, error } = await supabase
    .from('xedruo_identity')
    .select('xedruo_id,country_code,phone_e164,phone_verified_at,status,kyc_status,kyc_level')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as XedruoIdentity | null;
}

/** Create the shared Xedruo ID first, then attach the phone number without SMS OTP. */
export async function saveXedruoIdentity(input: {
  userId: string;
  countryCode: string;
  phoneE164: string;
}): Promise<XedruoIdentity> {
  const countryCode = input.countryCode.trim().toUpperCase();
  const phoneE164 = input.phoneE164.trim();

  if (!/^[A-Z]{2}$/.test(countryCode)) throw new Error('Select your issuing country.');
  if (!/^\+[1-9][0-9]{7,14}$/.test(phoneE164)) throw new Error('Enter a valid international phone number.');

  const { error: issueError } = await supabase.rpc('ensure_xedruo_identity', {
    p_country_code: countryCode,
  });
  if (issueError) throw new Error(issueError.message);

  const { error: phoneError } = await supabase.rpc('set_xedruo_identity_phone', {
    p_country_code: countryCode,
    p_phone_e164: phoneE164,
  });
  if (phoneError) throw new Error(phoneError.message);

  const identity = await getXedruoIdentity(input.userId);
  if (!identity?.xedruo_id || !identity.phone_e164) {
    throw new Error('Your shared Xedruo identity could not be confirmed. Please try again.');
  }
  return identity;
}
