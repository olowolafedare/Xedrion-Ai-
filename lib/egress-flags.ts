/** Network egress features stay disabled unless explicitly enabled by an operator. */
export function isExplicitlyEnabled(value: string | undefined): boolean {
  return value === "true";
}

export function canSetPluginStatus(status: unknown, egressFlag: string | undefined): boolean {
  if (status === "disabled") return true;
  return status === "connected" && isExplicitlyEnabled(egressFlag);
}
