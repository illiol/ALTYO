import { fullDate } from './journal';
import maplibregl from 'maplibre-gl';
import { POI_LABEL, poiLetter, type PointOfInterest } from './mapLayers';

/** Pastille d'un point sur la carte ; la toucher ouvre son nom, son type, sa source et sa note. */
export function poiMarker(p: PointOfInterest): maplibregl.Marker {
  const el = document.createElement('div');
  // la zone de toucher déborde la pastille (44 px)
  el.className = `w-5 h-5 rounded-full border-2 border-white text-xs font-bold flex items-center justify-center cursor-pointer after:absolute after:-inset-3 after:content-[''] ${p.type === 'danger' ? 'bg-rose-500 text-white' : 'bg-sky-400 text-slate-950'}`;
  el.textContent = poiLetter(p.type);
  el.title = p.name;
  const box = document.createElement('div');
  [p.name, POI_LABEL[p.type], `Source : ${p.source}`, `Date : ${p.date ? fullDate(p.date) : 'non renseignée'}`, p.note ?? ''].filter(Boolean).forEach((line, i) => {
    const row = document.createElement(i === 0 ? 'strong' : 'div');
    row.textContent = line;
    row.style.color = '#0B1120';
    row.style.overflowWrap = 'anywhere';
    box.appendChild(row);
  });
  const marker = new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).setPopup(new maplibregl.Popup({ offset: 14 }).setDOMContent(box));
  el.setAttribute('aria-label', `${POI_LABEL[p.type]} : ${p.name}`); // après Marker, qui pose « Map marker »
  return marker;
}
