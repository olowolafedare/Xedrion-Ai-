// These are public client settings; EAS may override them per environment.
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'https://xedrion-ai.vercel.app').replace(/\/$/, '');
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://ydhgxyklucrcqmivtvcu.supabase.co';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_SBS-hnI6lAOdi5UnrLu2HA_GlvG0_av';
export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL || `${API_BASE_URL}/privacy`;
export const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL || `${API_BASE_URL}/terms`;
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'support@xedruo.com';
