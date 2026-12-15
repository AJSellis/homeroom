'use client';
import { useState } from 'react';

export function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="share">
      <code>{text}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setDone(true);
            setTimeout(() => setDone(false), 1800);
          } catch {}
        }}
      >
        {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
