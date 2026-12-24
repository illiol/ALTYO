import { useState } from 'react';
import { AdviceCard } from '../../components/AdviceCard';
import type { Advice } from '../../domain/coachAdvice';
import type { PlannedSession, SportId } from '../../types/altyo';

interface Props {
  advice: Advice;
  today: string;
  sessions: PlannedSession[];
  userId: string;
  sport: SportId;
  onAdd: (session: PlannedSession) => void;
}

/** Aujourd'hui › Conseil du jour : règles seules, hors ligne, jamais envoyé à l'IA (il peut citer une douleur). */
export function DayAdvice({ advice, today, sessions, userId, sport, onAdd }: Props) {
  const [adviceSkip, setAdviceSkip] = useState<string>(() => { try { return localStorage.getItem('altyo.adviceSkip') ?? ''; } catch { return ''; } });
  const skipKey = `${today}|${advice.kind}`;
  if (adviceSkip === skipKey) {
    return (
      <p className="text-sm text-slate-400">Conseil du jour masqué. <button type="button" onClick={() => { setAdviceSkip(''); try { localStorage.removeItem('altyo.adviceSkip'); } catch { /* */ } }} className="min-h-[44px] underline underline-offset-2 text-slate-200">Le réafficher</button></p>
    );
  }
  const s = advice.session;
  const planned = !!s && sessions.some((x) => x.date === today && x.title === s.title);
  return (
    <AdviceCard advice={advice} planned={planned}
      onSkip={() => { setAdviceSkip(skipKey); try { localStorage.setItem('altyo.adviceSkip', skipKey); } catch { /* */ } }}
      onAdd={() => {
        if (!s) return;
        const created: PlannedSession = {
          id: crypto.randomUUID(), userId, date: today, sport, title: s.title,
          sessionType: s.sessionType, phase: s.zone === 'Z1' ? 'recuperation' : 'developpement', targetDurationMin: s.durationMin,
          intensityZone: s.zone, targetLoad: Math.round(s.durationMin * (s.zone === 'Z1' ? 0.6 : 0.85)),
          description: `Proposée par le conseil du jour : ${advice.conseil}`, status: 'planned'
        };
        onAdd(created);
      }} />
  );
}
