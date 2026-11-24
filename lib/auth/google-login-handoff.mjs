export function isVerifiedUnknownGoogleAccount(result, stateMatches) {
  return result?.verified === true &&
    result?.error === "google_account_not_linked" &&
    stateMatches === true;
}

export function isFreshGoogleLoginNotice(notice, now = Date.now()) {
  return notice?.notice === "google_account_not_found" &&
    typeof notice.expiresAt === "number" &&
    notice.expiresAt > now;
}
