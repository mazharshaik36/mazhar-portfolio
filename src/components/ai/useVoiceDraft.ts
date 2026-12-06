import { useEffect, useRef, useState } from 'react';

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function useVoiceDraft(onTranscript: (text: string) => void) {
  const browser = typeof window === 'undefined' ? undefined : (window as SpeechWindow);
  const SpeechRecognition = browser?.SpeechRecognition ?? browser?.webkitSpeechRecognition;
  const active = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const [phase, setPhase] = useState<'idle' | 'listening' | 'finishing'>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => () => active.current?.abort(), []);

  function cancel() {
    active.current?.abort();
    setPhase('idle');
    setMessage('');
  }

  function toggle() {
    if (active.current) {
      if (phase === 'listening') active.current.stop();
      return;
    }
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en';
    recognition.interimResults = false;
    recognition.continuous = true;
    const transcript: string[] = [];
    let stopping = false;
    let restarting: ReturnType<typeof setTimeout> | undefined;
    let startedAt = 0;
    let immediateEnds = 0;

    function finish(message = '') {
      if (active.current !== session) return;
      active.current = null;
      clearTimeout(restarting);
      setPhase('idle');
      setMessage(message);
      if (transcript.length) onTranscript(transcript.join(' '));
    }

    const session = {
      stop() {
        stopping = true;
        setPhase('finishing');
        if (restarting !== undefined) {
          finish();
        } else {
          try {
            recognition.stop();
          } catch {
            finish();
          }
        }
      },
      abort() {
        active.current = null;
        clearTimeout(restarting);
        recognition.abort();
      },
    };

    function start() {
      restarting = undefined;
      startedAt = performance.now();
      try {
        recognition.start();
      } catch {
        finish('Voice typing could not start. Try again or type your message.');
      }
    }

    active.current = session;
    recognition.onresult = ({ results, resultIndex }) => {
      if (active.current !== session) return;
      const text = Array.from(results)
        .slice(resultIndex)
        .filter(({ isFinal }) => isFinal)
        .map((result) => result[0].transcript.trim())
        .filter(Boolean)
        .join(' ');
      if (text) {
        transcript.push(text);
        immediateEnds = 0;
      }
    };
    recognition.onerror = ({ error }) => {
      if (active.current !== session || error === 'no-speech') return;
      if (stopping && error === 'aborted') {
        finish();
        return;
      }
      finish(
        error === 'not-allowed' || error === 'service-not-allowed'
          ? 'Microphone access was denied. Allow it in your browser or type your message.'
          : 'Voice typing is unavailable right now. Try again or type your message.'
      );
    };
    recognition.onend = () => {
      if (active.current !== session) return;
      if (stopping) {
        finish();
        return;
      }
      immediateEnds = performance.now() - startedAt < 700 ? immediateEnds + 1 : 0;
      if (immediateEnds >= 3) {
        finish('The browser stopped voice typing. Press the microphone to continue.');
        return;
      }
      restarting = setTimeout(start, 160);
    };
    setMessage('');
    setPhase('listening');
    start();
  }

  return { supported: Boolean(SpeechRecognition), phase, message, toggle, cancel };
}
