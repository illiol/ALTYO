import React, { useState } from 'react';
import { Calculator } from 'lucide-react';
import { ftpFromTwentyMin, thresholdFromThirtyMin, vmaFromSixMin } from '../lib/performance';
import type { AthleteProfile } from '../types/altyo';
import { formatNumber, formatPace } from '../lib/format';

interface Props {
  profile: AthleteProfile;
  onSave: (patch: Partial<Pick<AthleteProfile, 'vmaKmh' | 'ftpWatts' | 'thresholdPaceSecKm' | 'thresholdHr'>>) => void;
}

const inp = 'w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-base';

/** Trois tests de terrain pour calculer sa VMA, son allure de seuil et sa FTP ; le résultat s'enregistre dans le profil. */
export const ThresholdCalculators: React.FC<Props> = ({ profile, onSave }) => {
  const [d6, setD6] = useState('');
  const [d30, setD30] = useState('');
  const [hr30, setHr30] = useState('');
  const [p20, setP20] = useState('');
  const [msg, setMsg] = useState<{ id: string; text: string; ok: boolean } | null>(null);

  const vma = vmaFromSixMin(d6);
  const thr = thresholdFromThirtyMin(d30, hr30);
  const ftp = ftpFromTwentyMin(p20);
  const say = (id: string, text: string, ok = true) => setMsg({ id, text, ok });

  return (
    <details className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs [&>*:not(summary)]:mt-3">
      <summary className="cursor-pointer text-sm font-semibold flex items-center gap-2">
        <Calculator className="w-4 h-4 text-emerald-400" aria-hidden="true" /> Calculer ma VMA, mon seuil et ma FTP
      </summary>
      <p className="text-slate-400">
        Ces valeurs servent à afficher l’allure ou la puissance cible de chaque séance. Ce sont des repères : fais chaque test reposé,
        après un bon échauffement, sur terrain plat. Ta VMA actuelle : {profile.vmaKmh ? `${formatNumber(profile.vmaKmh)} km/h` : 'indisponible'} · seuil :
        {profile.thresholdPaceSecKm ? ` ${formatPace(profile.thresholdPaceSecKm / 60)} /km` : ' indisponible'} · FTP : {profile.ftpWatts ? `${profile.ftpWatts} W` : 'indisponible'}.
      </p>

      <section className="space-y-2">
        <h3 className="text-slate-200 font-semibold">VMA (vitesse maximale aérobie), test de 6 minutes</h3>
        <p className="text-slate-400">Cours le plus loin possible en 6 minutes, puis note la distance.</p>
        <label className="block space-y-1"><span className="text-slate-300">Distance parcourue (m)</span>
          <input inputMode="numeric" value={d6} onChange={(e) => { setD6(e.target.value); setMsg(null); }} placeholder="1650" className={inp} /></label>
        {vma.ok === true && <p className="text-slate-200">Ta VMA : <strong>{formatNumber(vma.value.vmaKmh)} km/h</strong>, soit {formatPace(60 / vma.value.vmaKmh)} /km à 100 %.</p>}
        <button type="button" onClick={() => (vma.ok === true ? (onSave({ vmaKmh: vma.value.vmaKmh }), say('vma', `VMA enregistrée : ${formatNumber(vma.value.vmaKmh)} km/h.`)) : say('vma', d6.trim() === '' ? 'Entre la distance.' : vma.error, false))}
          className="px-4 py-2.5 min-h-[44px] rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold">Enregistrer ma VMA</button>
        {msg?.id === 'vma' && <p role="status" className={msg.ok ? 'text-emerald-300' : 'text-amber-300'}>{msg.text}</p>}
      </section>

      <section className="space-y-2 border-t border-slate-800 pt-3">
        <h3 className="text-slate-200 font-semibold">Seuil, test de 30 minutes</h3>
        <p className="text-slate-400">Cours 30 minutes à fond régulier. Note la distance et, si tu as une montre cardio, la fréquence cardiaque moyenne des 20 dernières minutes.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1"><span className="text-slate-300">Distance (m)</span>
            <input inputMode="numeric" value={d30} onChange={(e) => { setD30(e.target.value); setMsg(null); }} placeholder="6000" className={inp} /></label>
          <label className="block space-y-1"><span className="text-slate-300">FC moyenne (facultatif)</span>
            <input inputMode="numeric" value={hr30} onChange={(e) => { setHr30(e.target.value); setMsg(null); }} placeholder="168" className={inp} /></label>
        </div>
        {thr.ok === true && <p className="text-slate-200">Allure de seuil : <strong>{formatPace(thr.value.paceSecKm / 60)} /km</strong>{thr.value.hr ? <>, fréquence cardiaque de seuil : <strong>{thr.value.hr} bpm</strong></> : ''}.</p>}
        <button type="button" onClick={() => (thr.ok === true ? (onSave({ thresholdPaceSecKm: thr.value.paceSecKm, thresholdHr: thr.value.hr }), say('thr', 'Seuil enregistré.')) : say('thr', d30.trim() === '' ? 'Entre la distance.' : thr.error, false))}
          className="px-4 py-2.5 min-h-[44px] rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold">Enregistrer mon seuil</button>
        {msg?.id === 'thr' && <p role="status" className={msg.ok ? 'text-emerald-300' : 'text-amber-300'}>{msg.text}</p>}
      </section>

      <section className="space-y-2 border-t border-slate-800 pt-3">
        <h3 className="text-slate-200 font-semibold">FTP vélo (puissance seuil), test de 20 minutes</h3>
        <p className="text-slate-400">Roule 20 minutes à fond régulier avec un capteur de puissance, puis note la puissance moyenne. La FTP vaut 95 % de cette valeur.</p>
        <label className="block space-y-1"><span className="text-slate-300">Puissance moyenne (W)</span>
          <input inputMode="numeric" value={p20} onChange={(e) => { setP20(e.target.value); setMsg(null); }} placeholder="250" className={inp} /></label>
        {ftp.ok === true && <p className="text-slate-200">Ta FTP : <strong>{ftp.value.ftpWatts} W</strong>.</p>}
        <button type="button" onClick={() => (ftp.ok === true ? (onSave({ ftpWatts: ftp.value.ftpWatts }), say('ftp', `FTP enregistrée : ${ftp.value.ftpWatts} W.`)) : say('ftp', p20.trim() === '' ? 'Entre la puissance.' : ftp.error, false))}
          className="px-4 py-2.5 min-h-[44px] rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold">Enregistrer ma FTP</button>
        {msg?.id === 'ftp' && <p role="status" className={msg.ok ? 'text-emerald-300' : 'text-amber-300'}>{msg.text}</p>}
      </section>
    </details>
  );
};
