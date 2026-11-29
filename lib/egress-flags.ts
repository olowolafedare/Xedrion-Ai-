/** Network egress features stay disabled unless explicitly enabled by an operator. */
export function isExplicitlyEnabled(value: string | undefined): boolean {
  return value === "true";
}
