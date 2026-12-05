export type ChatHistoryItem = { id: string };

/**
 * Append a page of chat history without duplicating records already loaded.
 */
export function appendUniqueChats<T extends ChatHistoryItem>(
  current: readonly T[],
  incoming: readonly T[],
): T[] {
  const seen = new Set(current.map((chat) => chat.id));
  const appended: T[] = [];

  for (const chat of incoming) {
    if (seen.has(chat.id)) continue;
    seen.add(chat.id);
    appended.push(chat);
  }

  return [...current, ...appended];
}
