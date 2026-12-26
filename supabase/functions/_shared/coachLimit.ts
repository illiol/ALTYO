// Demandes au coach IA par compte et par jour : une seule personne ne peut plus épuiser le quota gratuit de tous.
// Compteur tenu par la base (migration 20261227) : deux demandes en même temps comptent bien pour deux.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const COACH_PER_DAY = 40; // un message, une analyse ou un mot du jour = 1

/** Raison du refus, ou null. Compteur illisible (script SQL pas encore passé, panne) : on laisse passer, le coach marche comme avant. */
export async function coachLimit(userId: string): Promise<string | null> {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await admin.rpc('altyo_coach_call', { p_user: userId, p_max: COACH_PER_DAY });
  if (error) console.error('Compteur du coach illisible :', error.message);
  return data === false ? `Tu as atteint la limite de ${COACH_PER_DAY} demandes au coach pour aujourd’hui. Le compteur repart à zéro à minuit.` : null;
}
