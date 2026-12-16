/* Lecture anticipée de l'éditeur de rapport (demande Joe 16/12) : un cadre caché lit les données du site choisi,
   pour que le rapport soit prêt à l'ouverture. Pas sur téléphone, ni sans accès à l'éditeur. */
export function preloadEditor({ host, site, allowed, small, doc, base }) {
  if (!host || !site || !allowed || small) return;
  const done = host.editorDone || (host.editorDone = new Set());
  if (done.has(site)) return;
  done.add(site);
  const f = doc.createElement('iframe');
  f.hidden = true;
  f.title = 'Préchargement des rapports';
  f.src = `${base}editor/preload.html?${new URLSearchParams({ site, preload: '1' })}`;
  doc.body.appendChild(f);
}
