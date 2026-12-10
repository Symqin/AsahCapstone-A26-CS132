export function fromApiMessage(message) {
  if (message.role === 'user') return { role: 'user', text: message.content };
  return {
    role: 'assistant',
    text: message.content ?? message.reply,
    recommendation: message.recommendation ?? null,
    action: message.action ?? null,
  };
}
