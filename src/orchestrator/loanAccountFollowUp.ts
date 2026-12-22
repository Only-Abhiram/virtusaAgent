type ConversationMessage = {
  role: string;
  content: string;
};

/** Rebuild a pending account question when the customer supplies its LAN. */
export function getLoanAccountFollowUpQuestion(
  previousMessages: readonly ConversationMessage[],
  currentMessage: string,
): string | null {
  const accountNumber = currentMessage.match(/\bLN-[A-Z0-9]+(?:-[A-Z0-9]+)*\b/i)?.[0];
  const previousAssistantMessage = previousMessages.at(-1);
  if (
    !accountNumber ||
    previousAssistantMessage?.role !== "assistant" ||
    !/\b(?:could you|can you|please|i need|need|provide|share|confirm|tell me)\b.{0,60}\b(?:LAN|loan account number|loan ID)\b/i.test(
      previousAssistantMessage.content,
    )
  ) {
    return null;
  }

  const previousUserMessage = [...previousMessages]
    .reverse()
    .find((message) => message.role === "user");
  if (!previousUserMessage) return null;

  return `${previousUserMessage.content}\nThe customer supplied this loan account number (LAN): ${accountNumber}.`;
}
