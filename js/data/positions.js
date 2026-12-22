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

export const getPosition = (id) => POSITIONS.find((p) => p.id === id) || null;

export function eligiblePositions(heightCm) {
  const eligible = POSITIONS.filter((p) => heightCm >= p.minHeight - 12 && heightCm <= p.maxHeight + 12);
  if (eligible.length) return eligible;
  const distance = (p) => (heightCm < p.minHeight ? p.minHeight - heightCm : heightCm > p.maxHeight ? heightCm - p.maxHeight : 0);
  return [...POSITIONS].sort((a, b) => distance(a) - distance(b)).slice(0, 4);
}
