import { useLayoutEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import type { Evidence } from '../../../shared/ai';

function narrate(results: Evidence[], notice?: string) {
  const matches = Array.from(new Map(results.map((item) => [item.title, item])).values());
  const highlights = matches.slice(0, 3).map(({ title, excerpt }) => {
    const detail = excerpt?.replace(/^(?:title|subtitle|description|intro|focus|client):\s*/i, '');
    const label = title.replaceAll(' · ', ' — ');
    return detail ? `${label}. ${detail}` : label;
  });
  return [
    notice,
    matches.length
      ? 'Here are the closest matches from Mazhar’s portfolio.'
      : 'I couldn’t find a relevant match. Try a technology, project, or engineering responsibility.',
    ...highlights,
  ]
    .filter(Boolean)
    .join(' ');
}

export default function SearchVoiceGuide({
  results,
  notice,
  recording,
}: {
  results: Evidence[];
  notice?: string;
  recording: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState(false);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const supported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

  useLayoutEffect(() => {
    return () => {
      if (!utterance.current) return;
      utterance.current = null;
      window.speechSynthesis.cancel();
    };
  }, []);

  function toggle() {
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis.cancel();
      setPlaying(false);
      setSpeaking(false);
      return;
    }

    const speech = new SpeechSynthesisUtterance(narrate(results, notice));
    speech.lang = 'en';
    speech.rate = 0.96;
    utterance.current = speech;
    setError(false);
    setPlaying(true);
    speech.onstart = () => {
      if (utterance.current === speech) setSpeaking(true);
    };
    function finish(failed: boolean) {
      if (utterance.current !== speech) return;
      utterance.current = null;
      setPlaying(false);
      setSpeaking(false);
      setError(failed);
    }
    speech.onend = () => finish(false);
    speech.onerror = () => finish(true);
    window.speechSynthesis.speak(speech);
  }

  return (
    <div className="ai-search-guide">
      <img
        className="ai-guide-portrait"
        src="/portfolio-guide.jpg"
        alt=""
        data-speaking={speaking}
      />
      <div className="ai-guide-copy">
        <h4>Portfolio guide</h4>
        <p aria-live="polite">
          {!supported || error
            ? 'Voice playback is unavailable. Read the results below.'
            : 'Listen to a spoken summary of the results.'}
        </p>
      </div>
      {supported && (
        <button className="ai-guide-play" type="button" disabled={recording} onClick={toggle}>
          {playing ? (
            <Square size={14} aria-hidden="true" />
          ) : (
            <Play size={14} aria-hidden="true" />
          )}
          {playing ? 'Stop response' : 'Play response'}
        </button>
      )}
    </div>
  );
}
