export function createPkcePair(): { verifier: string; challenge: string };
export function matchesPkceChallenge(verifier: unknown, challenge: unknown): boolean;
export function constantTimeStringEqual(expected: unknown, actual: unknown): boolean;
