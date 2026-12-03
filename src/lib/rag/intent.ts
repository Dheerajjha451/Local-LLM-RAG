/** Only intercept unambiguous conversational messages; document questions use retrieval. */
export function conversationalReply(question: string): string | null {
  const q = question
    .toLowerCase()
    .trim()
    .replace(/[?!.,]+$/g, '')
    .trim();
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)$/.test(q))
    return 'Hello! I’m Context, an AI assistant that helps you find information in documents you can access. What would you like to know?';
  if (
    /^(who are you|what are you|what is your name|what's your name|tell me about yourself|introduce yourself)$/.test(
      q,
    )
  )
    return 'I’m Context, an AI assistant for your documents. I search the sources you can access and use relevant passages to help answer your questions with citations.';
  if (/^(what can you do|how can you help|help|what do you do)$/.test(q))
    return 'I can help answer questions using documents you upload or that are shared with you. Add a document, wait for it to finish indexing, then ask me a question about it.';
  if (/^(thanks|thank you|thank you very much|thx)$/.test(q)) return 'You’re welcome!';
  if (/^(bye|goodbye|see you)$/.test(q)) return 'Goodbye!';
  return null;
}
