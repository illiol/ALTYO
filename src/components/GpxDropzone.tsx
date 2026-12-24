import { useState } from 'react';
import { Upload } from 'lucide-react';

/** Zone d'import cliquable, avec glisser-déposer, à la place du champ de fichier natif. */
export function GpxDropzone({ onFile, label = 'Importer un tracé .GPX', accept = '.gpx', className = '' }: {
  onFile: (file: File) => void; label?: string; accept?: string; className?: string;
}) {
  const [over, setOver] = useState(false);
  const take = (f?: File) => { if (f) onFile(f); };
  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
      className={`flex items-center justify-center gap-2 min-h-[56px] px-4 rounded-xl border border-dashed cursor-pointer text-sm font-semibold text-slate-200 focus-within:outline focus-within:outline-2 focus-within:outline-sky-400 ${over ? 'border-sky-500 bg-sky-500/10' : 'border-slate-600 bg-[var(--bg-input)]'} ${className}`}
    >
      <Upload className="w-5 h-5 text-sky-400" aria-hidden="true" /> {label}
      <input type="file" accept={accept} className="sr-only" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
    </label>
  );
}
