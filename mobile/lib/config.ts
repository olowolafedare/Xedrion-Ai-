// Public configuration. Set these in mobile/.env (see .env.example) or in EAS environment variables.
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'https://xedrion-ai.vercel.app').replace(/\/$/, '');
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL || `${API_BASE_URL}/privacy`;
export const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL || `${API_BASE_URL}/terms`;
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'support@xedruo.com';
