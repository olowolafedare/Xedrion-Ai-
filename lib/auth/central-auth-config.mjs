export function getCentralAuthCompanyApiKey(env = process.env) {
  const configuredKey = typeof env.XEDRUO_CENTRAL_AUTH_API_KEY === "string"
    ? env.XEDRUO_CENTRAL_AUTH_API_KEY.trim()
    : "";
  if (configuredKey) return configuredKey;

  const legacyKey = typeof env.XEDRION_CENTRAL_AUTH_API_KEY === "string"
    ? env.XEDRION_CENTRAL_AUTH_API_KEY.trim()
    : "";

  return legacyKey || null;
}
