export const queryLimits = { chat: 2000, fit: 16000, search: 500 };
export type Mode = keyof typeof queryLimits;
export type Evidence = { id: string; title: string; href: string; excerpt?: string };
export type Turn = { role: 'user' | 'assistant'; text: string };
export type Requirement = {
  requirement: string;
  status: 'demonstrated' | 'partial' | 'not evidenced';
  explanation: string;
  sourceIds: string[];
};
export type Duration = { label: string; months: number | null };
export type AIResponse = {
  answer?: string;
  error?: string;
  results?: Evidence[];
  sources?: Evidence[];
  assessment?: {
    summary: string;
    requirements: Requirement[];
    durations: Duration[];
    engineeringRoles?: {
      company: string;
      role: string;
      project: string;
      period: string;
      description: string;
    }[];
  };
};
export type ChatEvent =
  | { delta: string }
  | { sources: Evidence[]; related?: Evidence[] }
  | { fallback: { answer: string; results: Evidence[] } }
  | { error: string };

export function stripEvidenceMarkers(text: string, onEvidence?: (id: string) => void) {
  return text.replace(
    /[ \t]*\[\s*([a-z]+-\d+-\d+(?:\s*,\s*[a-z]+-\d+-\d+)*)\s*\]/gi,
    (_marker, ids: string) => {
      ids.split(',').forEach((id) => onEvidence?.(id.trim()));
      return '';
    }
  );
}

export async function* readFrames(body: ReadableStream<Uint8Array>, separator: string) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf(separator);
      while (boundary !== -1) {
        yield buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + separator.length);
        boundary = buffer.indexOf(separator);
      }
      if (done) break;
    }
    if (buffer.trim()) yield buffer;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
