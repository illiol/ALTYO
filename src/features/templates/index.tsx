import { Suspense, lazy, type ComponentType, type ReactElement } from 'react';

type Tout = typeof import('./tout');
export const chargerTemplates = () => import('./tout');
const piece = <K extends keyof Tout>(k: K) => lazy(() => chargerTemplates().then((m) => ({ default: m[k] as ComponentType<any> }))) as unknown as Tout[K];

export const Accueil = piece('Accueil'), Semaine = piece('Semaine'), Programme = piece('Programme'), Seance = piece('Seance');
export const Galerie = piece('Galerie'), Cretes = piece('Cretes'), ProfilZones = piece('ProfilZones'), Affiche = piece('Affiche');
export const Progres = piece('Progres'), Stats = piece('Stats'), Reste = piece('Reste');
export const Preuves = piece('Preuves'), Couloir = piece('Couloir'), Curseurs = piece('Curseurs'), Dossard = piece('Dossard');

/** Place gardée pendant le chargement du morceau (quelques dizaines de millisecondes, une seule fois). */
export const Attente = ({ h = 160, children }: { h?: number; children: ReactElement | false | null | undefined }) => (
  <Suspense fallback={<div aria-hidden="true" className="rounded-2xl bg-slate-800/40" style={{ height: h }} />}>{children}</Suspense>
);
