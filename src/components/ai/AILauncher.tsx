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
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setLoaded(true);
          setOpen(true);
        }}
      >
        <Sparkles size={19} /> Explore with AI <ArrowUpRight size={15} />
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
