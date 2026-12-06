import { useEffect, useRef } from 'react';

const barCount = 128;
const sampleInterval = 64;

export default function VoiceWaveform({ listening }: { listening: boolean }) {
  const waveform = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!listening || !waveform.current || !navigator.mediaDevices?.getUserMedia) return;

    const AudioContextClass =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    const track = waveform.current.querySelector<HTMLDivElement>('.ai-waveform-track');
    if (!track) return;
    const bars = Array.from(track.querySelectorAll('span'));
    const history = new Float32Array(barCount);
    let stopped = false;
    let frame = 0;
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;

    function release() {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      stream = undefined;
      if (context && context.state !== 'closed') void context.close().catch(() => {});
      context = undefined;
    }

    async function startMeter() {
      const captured = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (stopped) {
        captured.getTracks().forEach((track) => track.stop());
        return;
      }

      stream = captured;
      context = new AudioContextClass!();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      if (context.state === 'suspended') await context.resume();
      if (stopped) return;

      const samples = new Float32Array(analyser.fftSize);
      let sampleTime: number | undefined;
      let volume = 0;
      function sample(time: number) {
        sampleTime ??= time - sampleInterval;
        const elapsed = time - sampleTime;
        if (elapsed >= sampleInterval) {
          sampleTime = time - (elapsed % sampleInterval);
          analyser.getFloatTimeDomainData(samples);
          let squared = 0;
          for (const value of samples) squared += value * value;
          const rms = Math.sqrt(squared / samples.length);
          const level = Math.min(
            1,
            Math.max(0, (20 * Math.log10(Math.max(rms, 0.00001)) + 60) / 48)
          );
          volume += (level - volume) * (level > volume ? 0.8 : 0.4);
          history.copyWithin(0, 1);
          history[barCount - 1] = volume;
          bars.forEach((bar, index) => {
            bar.style.setProperty('--voice-level', history[index].toFixed(3));
          });
        }
        const progress = (time - sampleTime) / sampleInterval;
        track.style.setProperty('--voice-scroll', String(1 - progress));
        frame = requestAnimationFrame(sample);
      }
      frame = requestAnimationFrame(sample);
    }

    void startMeter().catch(release);
    return release;
  }, [listening]);

  return (
    <div className="ai-waveform" ref={waveform} aria-hidden="true">
      <div className="ai-waveform-track">
        {Array.from({ length: barCount }, (_, index) => (
          <span key={index} />
        ))}
      </div>
    </div>
  );
}
