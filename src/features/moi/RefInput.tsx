import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { REF_LIMITS, parseRef, refText, type RefField } from '../../lib/profileRefs';

interface Props {
  field: RefField;
  value?: number;
  hint?: ReactNode;
  onChange: (value: number | undefined) => void;
}

/** Repère chiffré du profil : la saisie n'est jamais effacée, seule une valeur vraisemblable est enregistrée. */
export function RefInput({ field, value, hint, onChange }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(refText(value));
  const [checked, setChecked] = useState(true); // message affiché en quittant le champ, pas pendant la frappe
  const { label, unit } = REF_LIMITS[field];
  const { error } = parseRef(field, text);
  // Valeur changée ailleurs (synchro au démarrage) : le champ suit, sauf si on est en train d'y écrire
  useEffect(() => { if (document.activeElement !== input.current) setText(refText(value)); }, [value]);
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-slate-400">{label}{unit && ` (${unit})`}</label>
      <input
        id={id}
        ref={input}
        inputMode={REF_LIMITS[field].decimals ? 'decimal' : 'numeric'}
        value={text}
        aria-invalid={checked && !!error}
        aria-describedby={checked && error ? `${id}-err` : undefined}
        onChange={(e) => {
          setText(e.target.value); setChecked(false);
          const r = parseRef(field, e.target.value);
          if (!r.error) onChange(r.value);
        }}
        onBlur={() => setChecked(true)}
        className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
      />
      {checked && error
        ? <p id={`${id}-err`} role="alert" className="text-amber-300">{error} Valeur non enregistrée{value && !parseRef(field, refText(value)).error ? ` : ${refText(value)} reste utilisé` : ''}.</p>
        : hint && <p className="text-slate-500">{hint}</p>}
    </div>
  );
}
