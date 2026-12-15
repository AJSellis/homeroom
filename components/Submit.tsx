'use client';
import { useFormStatus } from 'react-dom';

export function Submit({ children, className = 'pri', pending }: { children: React.ReactNode; className?: string; pending?: string }) {
  const { pending: p } = useFormStatus();
  return (
    <button className={className} disabled={p}>
      {p ? pending || 'Working…' : children}
    </button>
  );
}
