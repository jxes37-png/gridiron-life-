export const POSITIONS = [
  { id: 'QB', name: 'Quarterback', idealBMI: [24, 27], minHeight: 178, maxHeight: 205, key: ['footballIQ', 'composure', 'agility'], desc: "Le chef d'orchestre de l'attaque, il lit le jeu et distribue les passes." },
  { id: 'RB', name: 'Running Back', idealBMI: [23, 26], minHeight: 165, maxHeight: 193, key: ['speed', 'agility', 'strength'], desc: 'Porteur de balle explosif, il gagne des yards après contact.' },
  { id: 'WR', name: 'Wide Receiver', idealBMI: [22, 25], minHeight: 170, maxHeight: 198, key: ['speed', 'agility', 'endurance'], desc: 'Récepteur rapide, spécialisé dans les passes longues.' },
  { id: 'TE', name: 'Tight End', idealBMI: [25, 28], minHeight: 188, maxHeight: 203, key: ['strength', 'agility', 'footballIQ'], desc: 'Hybride bloqueur-récepteur, physique imposant.' },
  { id: 'OL', name: 'Ligne offensive', idealBMI: [29, 33], minHeight: 188, maxHeight: 210, key: ['strength', 'endurance', 'footballIQ'], desc: 'Protecte le quarterback et ouvre les brèches.' },
  { id: 'DL', name: 'Ligne défensive', idealBMI: [28, 32], minHeight: 183, maxHeight: 203, key: ['strength', 'endurance', 'agility'], desc: 'Plaque le porteur et met la pression sur le QB.' },
  { id: 'LB', name: 'Linebacker', idealBMI: [25, 28], minHeight: 180, maxHeight: 198, key: ['strength', 'agility', 'footballIQ'], desc: 'Cœur de la défense, polyvalent contre la course et la passe.' },
  { id: 'CB', name: 'Cornerback', idealBMI: [21, 24], minHeight: 168, maxHeight: 190, key: ['speed', 'agility', 'composure'], desc: 'Couvre les récepteurs, doit être rapide et sanguin-froid.' },
  { id: 'S', name: 'Safety', idealBMI: [23, 26], minHeight: 175, maxHeight: 193, key: ['speed', 'footballIQ', 'composure'], desc: 'Dernier rempart, il lit le jeu depuis l’arrière.' },
  { id: 'K', name: 'Kicker', idealBMI: [24, 27], minHeight: 170, maxHeight: 193, key: ['composure', 'footballIQ', 'agility'], desc: 'Botteur, décide des field goals et des points bonus.' },
];

export const POSITION_SIDES = {
  offense: { label: 'Attaque', icon: '🏈' },
  defense: { label: 'Défense', icon: '🛡️' },
  twoWay: { label: 'Attaque / Défense', icon: '⚡' },
  special: { label: 'Équipes spéciales', icon: '🎯' },
};

export const POSITION_TRACKS = [
  { id: 'OL', side: 'offense', name: 'Ligne offensive', options: ['OL'], desc: 'Tu bloques pour protéger le quarterback et ouvrir les courses.' },
  { id: 'TE_WR', side: 'offense', name: 'Tight end / receveur', options: ['TE', 'WR'], desc: 'Tu bloques et tu attrapes des passes. À 18 ans : tight end ou wide receiver.' },
  { id: 'WR', side: 'offense', name: 'Pur receveur', options: ['WR'], desc: 'Tu es spécialisé dans la réception et les routes de passe.' },
  { id: 'RB_WR', side: 'offense', name: 'Running back / receveur', options: ['RB', 'WR'], desc: 'Tu portes le ballon et tu reçois des passes. À 18 ans : running back ou wide receiver.' },
  { id: 'RB', side: 'offense', name: 'Pur running back', options: ['RB'], desc: 'Tu es spécialisé dans la course et les gains après contact.' },
  { id: 'QB_RB', side: 'offense', name: 'Quarterback / running back', options: ['QB', 'RB'], desc: 'Tu distribues les passes et tu portes aussi le ballon. À 18 ans : quarterback ou running back.' },
  { id: 'QB', side: 'offense', name: 'Pur quarterback', options: ['QB'], desc: 'Tu es spécialisé dans la lecture du jeu et la distribution des passes.' },
  { id: 'DL', side: 'defense', name: 'Ligne défensive', options: ['DL'], desc: 'Tu plaques le porteur et tu mets la pression sur le quarterback.' },
  { id: 'DL_LB', side: 'defense', name: 'Ligne défensive / linebacker', options: ['DL', 'LB'], desc: 'Tu presses le quarterback et tu plaques. À 18 ans : ligne défensive ou linebacker.' },
  { id: 'LB', side: 'defense', name: 'Pur linebacker', options: ['LB'], desc: 'Tu es spécialisé dans les plaquages contre la course et la passe.' },
  { id: 'LB_DB', side: 'defense', name: 'Linebacker / defensive back', options: ['LB', 'CB', 'S'], desc: 'Tu plaques et tu couvres. À 18 ans : linebacker, cornerback ou safety.' },
  { id: 'DB', side: 'defense', name: 'Cornerback / safety', options: ['CB', 'S'], desc: 'Tu couvres les receveurs depuis l’arrière. À 18 ans : cornerback ou safety.' },
  { id: 'CB', side: 'defense', name: 'Pur cornerback', options: ['CB'], desc: 'Tu es spécialisé dans la couverture rapide des receveurs.' },
  { id: 'S', side: 'defense', name: 'Pur safety', options: ['S'], desc: 'Tu es spécialisé dans la lecture du jeu et la dernière ligne de défense.' },
  { id: 'TE_LB', side: 'twoWay', name: 'Tight end / linebacker', options: ['TE', 'LB'], specialization: 'nfl', desc: 'Tu joues en attaque et en défense. Choix obligatoire entre les deux pour la NFL.' },
  { id: 'RB_LB', side: 'twoWay', name: 'Running back / linebacker', options: ['RB', 'LB'], specialization: 'college', desc: 'Tu joues en attaque et en défense. Choix obligatoire entre les deux dès l’université.' },
  { id: 'RB_CB', side: 'twoWay', name: 'Running back / cornerback', options: ['RB', 'CB'], specialization: 'college', desc: 'Tu joues en attaque et en défense. Choix obligatoire entre les deux dès l’université.' },
  { id: 'WR_CB', side: 'twoWay', name: 'Wide receiver / cornerback', options: ['WR', 'CB'], specialization: 'nflOptional', desc: 'Double rôle attaque/défense. En NFL, tu pourras garder les deux postes ou n’en garder qu’un.' },
  { id: 'WR_S', side: 'twoWay', name: 'Wide receiver / safety', options: ['WR', 'S'], specialization: 'nflOptional', desc: 'Double rôle attaque/défense. En NFL, tu pourras garder les deux postes ou n’en garder qu’un.' },
  { id: 'K', side: 'special', name: 'Kicker', options: ['K'], desc: 'Tu es spécialisé dans les field goals et les points bonus.' },
];

export const getPosition = (id) => POSITIONS.find((p) => p.id === id) || null;
export const getPositionTrack = (id) => POSITION_TRACKS.find((track) => track.id === id) || null;
export const hasHybridPosition = (player) => Array.isArray(player.positionOptions) && player.positionOptions.length > 1;

export function positionSpecializationDue(player, stage, age) {
  if (!hasHybridPosition(player) || player.flags?.twoWayConfirmed) return false;
  const rule = getPositionTrack(player.positionTrack)?.specialization || 'college';
  if (rule === 'college') return age >= 18 && ['high', 'college', 'nfl'].includes(stage);
  return stage === 'nfl';
}

export function positionRuleText(track) {
  const rule = track?.specialization || 'college';
  if (rule === 'nfl') return 'Choix obligatoire entre les deux postes pour la NFL.';
  if (rule === 'nflOptional') return 'En NFL, tu pourras confirmer le double rôle ou choisir un seul poste.';
  return 'Choix du poste définitif à 18 ans, dès l’université.';
}

export function playerPositionIds(player) {
  if (hasHybridPosition(player)) return player.positionOptions;
  return player.position ? [player.position] : [];
}

export function playerPositions(player) {
  return playerPositionIds(player).map((id) => getPosition(id)).filter(Boolean);
}

export function positionLabel(player) {
  const base = getPosition(player.position);
  if (hasHybridPosition(player)) {
    const track = getPositionTrack(player.positionTrack);
    const suffix = player.flags?.twoWayConfirmed ? ' (double rôle)' : ' (à préciser)';
    return `${track?.name || player.positionOptions.join(' / ')}${suffix}`;
  }
  return base?.name || '';
}

export function eligiblePositions(heightCm) {
  const eligible = POSITIONS.filter((p) => heightCm >= p.minHeight - 12 && heightCm <= p.maxHeight + 12);
  if (eligible.length) return eligible;
  const distance = (p) => (heightCm < p.minHeight ? p.minHeight - heightCm : heightCm > p.maxHeight ? heightCm - p.maxHeight : 0);
  return [...POSITIONS].sort((a, b) => distance(a) - distance(b)).slice(0, 4);
}
