import { track } from '../../analytics/tracker';
import { lazy, Suspense, useRef, useState } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import './ai.css';

const Workspace = lazy(() => import('./AIPortfolio'));

export default function AILauncher() {
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const launch = useRef<HTMLButtonElement>(null);

  return (
    <aside className="portfolio-ai">
      <button
        ref={launch}
        className="ai-launch"
        aria-label="Explore with AI"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          track('ai_opened');
          setLoaded(true);
          setOpen(true);
        }}
      >
        <Sparkles size={17} aria-hidden="true" />
        <span className="ai-launch-label">Explore with AI</span>
        <ArrowUpRight className="ai-launch-arrow" size={13} aria-hidden="true" />
      </button>
      {loaded && (
        <Suspense
          fallback={
            <span className="ai-launch-status" role="status">
              Opening AI workspace…
            </span>
          }
        >
          <Workspace
            open={open}
            onClose={() => {
              setOpen(false);
              launch.current?.focus();
            }}
          />
        </Suspense>
      )}
    </aside>
  );
}
