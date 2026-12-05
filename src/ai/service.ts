// The chat talks to this interface only. The real model call (server function, keys) is a separate task.
export type AiProposal = { id: string; summaryKey: string; params?: Record<string, string | number> };
export type AiReply = { text: string; proposal?: AiProposal };
export interface AiService {
  send(message: string, language: string): Promise<AiReply>;
}

/** Stand-in used until the real service exists. It never changes anything by itself. */
export const mockAiService: AiService = {
  async send(message) {
    const lower = message.toLowerCase();
    if (lower.includes('sip') || lower.includes('water')) {
      return { text: 'mock.sipReply', proposal: { id: 'mock-sip', summaryKey: 'ai.proposal.moveSip', params: { time: '16:00' } } };
    }
    return { text: 'mock.generalReply' };
  },
};
