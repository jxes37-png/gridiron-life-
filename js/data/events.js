import { chance, pick, pickWeighted, randInt, rand, clamp, shuffle } from '../core/rng.js';
import { resolveIdentity, resolveParents, partnerForPlayer, familyStatusText } from '../core/npc.js';
import { effectiveStat, overall, idealBMIRange, bmi } from '../core/physical.js';
import { age, addHistory, applyEffects, fullName } from '../core/state.js';
import { POSITION_SIDES, POSITION_TRACKS, getPosition, getPositionTrack, positionRuleText } from './positions.js';
import { getCollege, COLLEGES } from './colleges.js';
import { getTeam, teamFullName } from './teams.js';
import { getCity } from './cities.js';
import { NPC_FIRST, NPC_LAST, TATTOOS } from './names.js';
import {
  computeStars, generateCollegeOffers, commitToCollege, runDraft, signUndrafted,
  extensionOffer, marketOffer, signNflContract, applyRetirement, computeHOF, computeLegacy,
  teamFromNfl,
} from '../core/career.js';

const SPEAKERS = {
  coach: (s) => ({ name: s.player.npcs.coachName, role: 'Coach', key: 'coach' }),
  parents: (s) => ({ name: resolveParents(s).map((parent) => parent.name).join(' & ') || 'Ta famille', role: 'Famille', key: 'parents' }),
  agent: (s) => ({ name: s.player.npcs.agentName, role: 'Agent', key: 'agent' }),
  partner: (s) => ({ name: s.player.npcs.partnerName || 'Ta partenaire', role: 'Relation', key: 'partner' }),
  rival: (s) => ({ name: s.player.npcs.rivalName, role: 'Rival', key: 'rival' }),
  media: (s) => ({ name: resolveIdentity(s, 'media')?.name || 'Les médias', role: 'Presse', key: 'media' }),
  doctor: (s) => ({ name: resolveIdentity(s, 'doctor')?.name || 'Le staff médical', role: 'Staff médical', key: 'doctor' }),
  sponsor: (s) => ({ name: resolveIdentity(s, 'sponsor')?.name || 'Une marque', role: 'Sponsor', key: 'sponsor' }),
  self: (s) => ({ name: s.player.firstName, role: 'Toi', key: 'self' }),
  narrator: () => ({ name: '', role: '', key: 'narrator' }),
};

const STATIC = [];
const STATIC_MAP = {};
const def = (o) => { STATIC.push(o); STATIC_MAP[o.id] = o; return o; };

def({ id: 'child_sport', stages: ['childhood'], speaker: 'parents', title: 'Premiers pas sportifs',
  text: 'À 5 ans, ta famille hésite : quel sport te faire découvrir ?',
  options: [
    { label: 'Football américain (flag)', hint: 'Potentiel +, moral +', effects: { potential: 4, morale: 5, flag: 'footballEarly' }, text: 'Dès le premier match de flag football, tu es accro. Ta famille sourit : elle a créé un monstre.' },
    { label: 'Football (soccer)', hint: 'Agilité +, endurance +', effects: { stats: { agility: 2, endurance: 2 } }, text: 'Tu develops des appuis felins. Peut-être utile, un jour, sur un terrain de foot US.' },
    { label: 'Rien, reste à la maison', hint: 'Moral +, QI Foot + (jeux vidéo)', effects: { morale: 6, stats: { footballIQ: 1 }, weight: 0.4 }, text: 'Manette en main, tu regardes des matchs à la TV. Tu comprends déjà les couvertures défensives.' },
  ] });

def({ id: 'child_family', stages: ['childhood'], speaker: 'parents', title: 'Situation familiale',
  text: (s) => `${familyStatusText(s)}\n\nLa vie à la maison n’est pas toujours simple. Comment grandis-tu ?`,
  options: [
    { label: 'Famille soudée et présente', hint: 'Relations parents +, moral +', effects: { rel: { parents: 15 }, morale: 8, flag: 'familySupport' }, text: 'Ta famille assiste à chacun de tes matchs, même sous la pluie.' },
    { label: 'Famille stricte', hint: 'Sang-froid +, QI Foot +', effects: { stats: { composure: 2, footballIQ: 2 }, rel: { parents: -5 } }, text: 'Des règles strictes, des devoirs d’abord. Tu deviens discipliné.' },
    { label: 'Famille qui galère financièrement', hint: 'Argent +, mental +', effects: { cash: -50, stats: { composure: 3 }, flag: 'toughStart' }, text: 'Tu apprends tôt la valeur d’un dollar et la faim de réussir.' },
  ] });

def({ id: 'child_neighborhood', stages: ['childhood'], speaker: 'narrator', title: 'Le quartier',
  text: (s) => `Tu grandis à ${getCity(s.player.birthCityId).city}. Ton quartier te façonne.`,
  options: [
    { label: 'Jouer dehors avec les grands', hint: 'Force +, sang-froid +', effects: { stats: { strength: 2, composure: 2 } }, text: 'Les aînés te recrutent dans leurs équipes. Tu ne recules devant personne.' },
    { label: 'Clubs et activités encadrées', hint: 'Charisme +, agilité +', effects: { stats: { charisma: 2, agility: 2 } }, text: 'Encadré par des éducateurs, tu apprends le jeu collectif.' },
    { label: 'Plutôt solitaire', hint: 'QI Foot +, moral -', effects: { stats: { footballIQ: 2 }, morale: -3 }, text: 'Tu observes plus que tu ne joues. Ton cerveau travaille.' },
  ] });

def({ id: 'child_rolemodel', stages: ['childhood'], speaker: 'narrator', title: 'Une idole locale',
  text: 'Un joueur du lycée de ta ville fait la une du journal local. Tu décides de…',
  options: [
    { label: 'Le suivre partout', hint: 'Potentiel +, moral +', effects: { potential: 3, morale: 5, flag: 'roleModel' }, text: 'Tu retiens chacun de ses mouvements. Un rêve est né.' },
    { label: 'Le défier un jour', hint: 'Force +, rivalité', effects: { stats: { strength: 2 }, rel: { rival: -10 } }, text: 'Tu te jures de le battre un jour. La rivalité est lancée.' },
  ] });

def({ id: 'child_food', stages: ['childhood'], speaker: 'parents', title: 'Habitudes alimentaires',
  text: 'À table, tes habitudes se forment. Elles te suivront longtemps.',
  options: [
    { label: 'Bien manger, comme à la maison', hint: 'Santé +', effects: { health: 5, flag: 'goodDiet' }, text: 'Légumes, protéines, eau. Ton corps te remerciera.' },
    { label: 'Fast-food et sodas', hint: 'Moral +, poids +, métabolisme lent', effects: { morale: 4, weight: 0.6, flag: 'junkfoodKid' }, text: 'Burger-frites tous les vendredis. Delicious… et collant.' },
  ] });

def({ id: 'child_school', stages: ['childhood'], speaker: 'narrator', title: 'L’école primaire',
  text: 'Premiers bulletins scolaires. Tu es plutôt…',
  options: [
    { label: 'Bon élève', hint: 'QI Foot +, flag études', effects: { stats: { footballIQ: 2 }, flag: 'goodStudent' }, text: 'Tes notes sont bonnes. Plus tard, cela ouvrira des portes.' },
    { label: 'Clown de la classe', hint: 'Charisme +', effects: { stats: { charisma: 3 } }, text: 'Tout le monde te connaît. Le charisme, ça se cultive tôt.' },
  ] });

def({ id: 'junior_first_contact', stages: ['junior'], speaker: 'coach', title: 'Premier vrai contact',
  text: 'En Pop Warner, on introduit les plaquages. Ton coach te demande si tu es prêt.',
  options: [
    { label: 'Oui, je fonce', hint: 'Force +, risque de petite blessure', outcomes: [
      { p: 3, good: true, text: 'Tu plaqué tout ce qui bouge. Les coaches remarquent ton courage.', effects: { stats: { strength: 2, composure: 1 }, rel: { coach: 8 } } },
      { p: 1, text: 'Tu te fais mal en plaquant trop fort. Quelque temps de repos.', effects: { injury: { label: 'Bobos de débutant', weeks: 2 }, health: -5 } },
    ] },
    { label: 'J’apprends d’abord la technique', hint: 'QI Foot +, agilité +', effects: { stats: { footballIQ: 2, agility: 1 }, rel: { coach: 4 } }, text: 'Épaules basses, tête relevée. Les fondamentaux rentrent.' },
  ] });

def({ id: 'junior_growth', stages: ['junior'], speaker: 'parents', title: 'Poussée de croissance',
  text: 'Tes pantalons raccourcissent à vue d’œil. Ton corps change vite.',
  options: [
    { label: 'Manger beaucoup pour accompagner', hint: 'Poids +, force +', effects: { weight: 1.5, stats: { strength: 2 }, health: 2 }, text: 'Tu manges comme un ogre. Ta force suit ta croissance.' },
    { label: 'Garder une alimentation équilibrée', hint: 'Agilité +, santé +', effects: { stats: { agility: 2 }, health: 4 }, text: 'Tu restes souple et rapide malgré les centimètres.' },
  ] });

def({ id: 'junior_teammate', stages: ['junior'], speaker: 'self', title: 'Un coéquipier en difficulté',
  text: 'Un coéquipier se fait moquer au vestiaire. Tu…',
  options: [
    { label: 'Le défends', hint: 'Relations +, charisme +', effects: { rel: { friends: 10 }, stats: { charisma: 2 } }, text: 'Il te sera reconnaissant toute sa vie. Le vestiaire respecte.' },
    { label: 'Rire avec les autres', hint: 'Moral + court terme, relations -', effects: { morale: 3, rel: { friends: -10 } }, text: 'Sur le moment c’est drôle. Puis tu croises son regard.' },
  ] });

def({ id: 'junior_grades', stages: ['junior'], speaker: 'parents', title: 'Bulletins et entraînements',
  text: 'Tes notes baissent. Ta famille menace de te retirer du football.',
  options: [
    { label: 'Assurer à l’école', hint: 'QI Foot +, relations +', effects: { stats: { footballIQ: 2 }, rel: { parents: 8 }, flag: 'goodStudent' }, text: 'Tu redresses la barre. Football ET études, c’est possible.' },
    { label: 'Négliger l’école', hint: 'Entraînement +, relations -', effects: { stats: { strength: 1, speed: 1 }, rel: { parents: -12 }, morale: -3 }, text: 'Tu choisies le terrain. Ta famille est déçue.' },
  ] });

def({ id: 'junior_video_game', stages: ['junior'], speaker: 'narrator', title: 'Soirée jeu vidéo',
  text: 'Ton jeu de football préféré sort. Ta soirée est jouée d’avance.',
  options: [
    { label: 'Jouer toute la nuit', hint: 'Moral +, QI Foot +, poids +', effects: { morale: 5, stats: { footballIQ: 1 }, weight: 0.3, health: -2 }, text: 'Tu connais maintenant toutes les formations par cœur. Tes yeux piquent.' },
    { label: 'Jouer une heure puis dormir', hint: 'Santé +', effects: { health: 4, morale: 2 }, text: 'Raisonnable. Demain, tu seras frais pour l’entraînement.' },
  ] });

def({ id: 'junior_parent_pressure', stages: ['junior'], speaker: 'parents', title: 'Pression parentale',
  text: 'Ta famille rêve de te voir en NFL. Elle en parle… beaucoup.',
  options: [
    { label: 'Utiliser ça comme motivation', hint: 'Potentiel +, moral -', effects: { potential: 3, morale: -4, rel: { parents: 5 } }, text: 'La pression forge les diamants. Toi, tu forkies.' },
    { label: 'Poser des limites', hint: 'Sang-froid +, relations -', effects: { stats: { composure: 2 }, rel: { parents: -8 }, morale: 4 }, text: 'Tu dis calmement que c’est TA carrière. Ta famille réfléchit.' },
  ] });

def({ id: 'middle_puberty', stages: ['middle'], speaker: 'doctor', title: 'Puberté et morphologie',
  text: 'Ton corps se transforme. Le médecin scolaire fait un point avec toi.',
  options: [
    { label: 'Prendre du muscle proprement', hint: 'Force +, poids +', effects: { stats: { strength: 3 }, weight: 2, health: 2 }, text: 'Un programme adapté. Tu gagnes en puissance sans te blesser.' },
    { label: 'Rester fin et rapide', hint: 'Vitesse +, agilité +', effects: { stats: { speed: 2, agility: 2 }, weight: -0.5 }, text: 'Tu privilégies la vitesse. Les défenseurs te détestent déjà.' },
    { label: 'Ne rien changer', hint: 'Moral +', effects: { morale: 4, weight: 0.8 }, text: 'Tu continues ta vie. Ton poids derive un peu, tranquillement.' },
  ] });

def({ id: 'middle_rival', stages: ['middle'], speaker: 'rival', title: 'Naissance d’une rivalité',
  text: (s) => `${s.player.npcs.rivalName} te nargue après un match. Il dit que tu ne percepteras jamais.`,
  options: [
    { label: 'Répondre sur le terrain', hint: 'Force +, rivalité -', effects: { stats: { strength: 2, composure: 1 }, rel: { rival: -15 }, morale: 4 }, text: 'Tu lui plantes un plaquage mémorable. Il se taira… ou reviendra plus fort.' },
    { label: 'Sourire et serrer sa main', hint: 'Sang-froid +, charisme +', effects: { stats: { composure: 2, charisma: 2 }, rel: { rival: 5 } }, text: 'Ta classe le désarçonne. Peut-être qu’un respect naît.' },
  ] });

def({ id: 'middle_weights', stages: ['middle'], speaker: 'coach', title: 'La salle de musculation',
  text: 'Le coach propose un programme de musculation avancé pour ton âge.',
  options: [
    { label: 'Suivre le programme à fond', hint: 'Force ++, risque de blessure', outcomes: [
      { p: 2, good: true, text: 'Ta force explose. Les coaches adverses notent ton nom.', effects: { stats: { strength: 4 }, weight: 1.5 } },
      { p: 1, text: 'Trop lourd, trop tôt. Ton dos te fait souffrir.', effects: { injury: { label: 'Dos douloureux', weeks: 4 }, health: -8, stats: { strength: 2 } } },
    ] },
    { label: 'Privilégier le poids du corps', hint: 'Agilité +, endurance +', effects: { stats: { agility: 2, endurance: 2 } }, text: 'Pompes, tractions, gainage. Un physique de gymnaste.' },
  ] });

def({ id: 'middle_crush', stages: ['middle'], speaker: 'narrator', title: 'Première amour',
  text: 'Quelqu’un te plaît au collège. Tu…',
  options: [
    { label: 'L’inviter au prochain match', hint: 'Charisme +, moral +', outcomes: [
      { p: 2, good: true, text: 'Elle dit oui ! Tu marches sur un nuage pendant une semaine.', effects: { morale: 10, stats: { charisma: 2 }, rel: { partner: 15 } } },
      { p: 1, text: 'Elle refuse poliment. Toi, tu apprends la résilience.', effects: { morale: -6, stats: { composure: 2 } } },
    ] },
    { label: 'Rester concentré sur le foot', hint: 'QI Foot +', effects: { stats: { footballIQ: 2 }, morale: -2 }, text: 'Pas de distraction. Tes playbooks sont impeccables.' },
  ] });

def({ id: 'middle_scout_camp', stages: ['middle'], speaker: 'coach', title: 'Camp de détection',
  text: 'Un camp de détection régional arrive en ville. Participation payante.',
  options: [
    { label: 'Y participer (50 $)', hint: 'Réputation +, potentiel +', cond: (s) => s.player.finances.cash >= 50, effects: { cash: -50, stats: { reputation: 3 }, potential: 2 }, text: 'Des recruteurs te repère. Ton nom circule déjà.' },
    { label: 'Passer ton tour', hint: 'Argent économisé', effects: { cash: 10, morale: -2 }, text: 'Tu regardes les autres partir. Peut-être une prochaine fois.' },
  ] });

def({ id: 'middle_junkfood', stages: ['middle'], speaker: 'self', title: 'Fringale de minuit',
  text: 'Minuit. Le frigo contient des restes de pizza. Demain, match important.',
  options: [
    { label: 'Céder à la pizza', hint: 'Moral +, poids +', effects: { morale: 5, weight: 0.7, health: -2 }, text: 'Délicieux. Ta balance, beaucoup moins.' },
    { label: 'Prendre un encas sain', hint: 'Santé +, endurance +', effects: { health: 3, stats: { endurance: 1 } }, text: 'Fruits et protéines. Ton corps te remercie en silence.' },
  ] });

def({ id: 'hs_coach_motivation', stages: ['high'], speaker: 'coach', title: 'Le discours du coach',
  text: (s) => `${s.player.npcs.coachName} te prend à part : « Tu as du talent, mais le talent ne suffit pas. »`,
  options: [
    { label: 'Travailler plus dur que tout le monde', hint: 'Force +, endurance +, santé -', effects: { stats: { strength: 2, endurance: 2 }, health: -4, rel: { coach: 8 } }, text: 'Premier arrivè, dernier parti. Le coach te remarque.' },
    { label: 'Travailler intelligemment', hint: 'QI Foot +, sang-froid +', effects: { stats: { footballIQ: 2, composure: 2 }, rel: { coach: 5 } }, text: 'Tu étudies les tendencies adverses. Les victoires suivent.' },
  ] });

def({ id: 'hs_party', stages: ['high'], speaker: 'narrator', title: 'Grosse soirée',
  text: 'Une fête géante ce samedi. Match crucial le lundi.',
  options: [
    { label: 'Y aller et s’amuser', hint: 'Moral ++, risque', outcomes: [
      { p: 2, good: true, text: 'Soirée légendaire, et tu assures quand même lundi. Mythe.', effects: { morale: 12, stats: { charisma: 2 } } },
      { p: 1, text: 'Gueule de bois monumental. Le coach te laisse sur le banc.', effects: { morale: -6, health: -8, rel: { coach: -10 }, flag: 'partyBoy' } },
    ] },
    { label: 'Rester à la maison', hint: 'Santé +, endurance +', effects: { health: 5, stats: { endurance: 1 }, morale: -2 }, text: 'Tes coéquipiers racontent la soirée. Toi, tu gagnes ton match.' },
  ] });

def({ id: 'hs_grades', stages: ['high'], speaker: 'parents', title: 'Éligibilité académique',
  text: 'Tes notes menacent ton éligibilité sportive. Il faut réagir.',
  options: [
    { label: 'Suivre des cours de soutien', hint: 'QI Foot +, argent -', effects: { cash: -100, stats: { footballIQ: 2 }, flag: 'goodStudent', rel: { parents: 6 } }, text: 'Tu retrouves ton éligibilité et de meilleures notes.' },
    { label: 'Tricher sur un devoir', hint: 'Risqué', outcomes: [
      { p: 1, good: true, text: 'Ça passe. Mais tu ne dors pas bien.', effects: { morale: -4, flag: 'cheater' } },
      { p: 2, text: 'Pris la main dans le sac. Suspension et réputation en berne.', effects: { stats: { reputation: -8 }, rel: { coach: -15, parents: -15 }, morale: -10, flag: 'cheater' } },
    ] },
  ] });

def({ id: 'hs_rival_game', stages: ['high'], speaker: 'rival', title: 'Le match de la rivalité',
  text: (s) => `Cette semaine, c’est contre ${s.player.npcs.rivalName} et son équipe. Tout le lycée sera là.`,
  options: [
    { label: 'Lui promettre une leçon', hint: 'Force +, concentration', effects: { stats: { strength: 2, composure: 1 }, rel: { rival: -5 }, morale: 5 }, text: 'Le match sera électrique. Tu affûtes tes armes.' },
    { label: 'Rester focus sur le jeu collectif', hint: 'QI Foot +, relations +', effects: { stats: { footballIQ: 2 }, rel: { friends: 5, coach: 4 } }, text: 'Tu recentres le vestiaire. L’équipe te suit.' },
  ] });

def({ id: 'hs_girlfriend', stages: ['high'], speaker: 'partner', title: 'Une relation sérieusement',
  text: (s) => { if (!s.player.npcs.partnerName) s.player.npcs.partnerName = partnerForPlayer(s).name; return `${s.player.npcs.partnerName} veut que tu assayes à ses parents ce week-end.`; },
  options: [
    { label: 'Y aller et faire bonne impression', hint: 'Relation +, charisme +', effects: { rel: { partner: 12 }, stats: { charisma: 2 }, morale: 5 }, text: 'Ses parents t’apprécient. Ta relation se solidifie.' },
    { label: 'Préférer un stage de détection', hint: 'Réputation +, relation -', effects: { stats: { reputation: 3 }, rel: { partner: -12 }, potential: 1 }, text: 'Tu choisis le foot. Elle comprend, mais ça pince.' },
  ] });

def({ id: 'hs_injury_big', stages: ['high'], speaker: 'doctor', title: 'Blessure pendant un match',
  text: 'Un plaquage malheureux. Le verdict tombe : tu es sur la touche.',
  options: [
    { label: 'Suivre la rééducation à la lettre', hint: 'Retour plus fort', effects: { injury: { label: 'Blessure au genou', weeks: 6 }, health: -5, stats: { composure: 2 }, flag: 'rehabDone' }, text: 'Des mois de rééducation. Tu reviendras plus intelligent.' },
    { label: 'Brûler les étapes pour revenir vite', hint: 'Risque de rechute', outcomes: [
      { p: 1, good: true, text: 'Tu reviens plus tôt que prévu. Le staff est impressionné.', effects: { injury: { label: 'Blessure au genou', weeks: 3 }, stats: { strength: 1 } } },
      { p: 2, text: 'Rechute immédiate. La blessure s’aggrave.', effects: { injury: { label: 'Genou gravement touché', weeks: 14 }, health: -15, morale: -10 } },
    ] },
  ] });

def({ id: 'hs_social_media', stages: ['high'], speaker: 'media', title: 'Les réseaux sociaux',
  text: 'Une vidéo de toi fait le buzz. Les commentaires affluent.',
  options: [
    { label: 'Surfer sur la vague', hint: 'Réputation ++, risque', outcomes: [
      { p: 2, good: true, text: 'Des milliers d’abonnés. Des recruteurs partagent ta vidéo.', effects: { stats: { reputation: 6, charisma: 2 }, morale: 6 } },
      { p: 1, text: 'Un commentaire vieux de toi refait surface. Bad buzz.', effects: { stats: { reputation: -6 }, morale: -8 } },
    ] },
    { label: 'Rester discret', hint: 'Sang-froid +', effects: { stats: { composure: 2 }, morale: 2 }, text: 'Tu laisses ton jeu parler sur le terrain.' },
  ] });

def({ id: 'hs_tattoo_first', stages: ['high'], speaker: 'parents', title: 'Envie de tatouage',
  text: 'Ton coéquipier vient de se faire tatouer. Toi aussi, tu y penses.',
  options: [
    { label: 'Petit tatouage discret (150 $)', hint: 'Charisme +, parents -', cond: (s) => s.player.finances.cash >= 150 && s.player.age >= 16, run: (s) => {
      s.player.appearance.tattoo = { motif: pick(s, TATTOOS.filter((t) => t.id !== 'aucun')).id, zone: 'bras-droit' };
      return { text: 'Un petit motif sur le bras. Ta famille fait la tête, tes coéquipiers valider.', effects: { cash: -150, stats: { charisma: 2 }, rel: { parents: -6 } } };
    } },
    { label: 'Attendre d’être majeur', hint: 'Sagesse +', effects: { stats: { composure: 1 }, rel: { parents: 5 } }, text: 'Tu patientes. Ta famille te remercie en silence.' },
  ] });

def({ id: 'hs_job', stages: ['high'], speaker: 'parents', title: 'Un job à mi-temps',
  text: 'La famille a besoin d’argent. Un job au supermarché s’offre à toi.',
  options: [
    { label: 'Travailler le week-end', hint: 'Argent +, fatigue -', effects: { cash: 250, health: -4, morale: -3, stats: { endurance: 1 } }, text: 'Des billets qui arrivent, et des jambes lourdes le lundi.' },
    { label: 'Refuser pour préserver ta carrière', hint: 'Entraînement +, parents -', effects: { stats: { speed: 1 }, rel: { parents: -8 }, potential: 1 }, text: 'Tu choisis le terrain. Ta famille tirole la gueule.' },
  ] });

def({ id: 'hs_playing_time', stages: ['high'], speaker: 'coach', title: 'Temps de jeu',
  text: 'Le coach hésite entre toi et un autre joueur pour le poste de titulaire.',
  options: [
    { label: 'Prouver ta valeur à l’entraînement', hint: 'Stats +, coach +', outcomes: [
      { p: 2, good: true, text: 'Tu arrachés ta place de titulaire.', effects: { rel: { coach: 10 }, stats: { reputation: 3 }, morale: 6 } },
      { p: 1, text: 'L’autre garde sa place. Tu dois patienter.', effects: { rel: { coach: -4 }, morale: -5 } },
    ] },
    { label: 'Faire pression médiatique', hint: 'Réputation +, coach -', effects: { stats: { reputation: 2 }, rel: { coach: -12 }, morale: -2 }, text: 'Ton nom dans les journaux. Le coach déteste ça.' },
  ] });

def({ id: 'college_hazing', stages: ['college'], speaker: 'narrator', title: 'Bizutage de freshman',
  text: 'Les seniors te réservent un bizutage « traditionnel » au vestiaire.',
  options: [
    { label: 'Participer au spectacle', hint: 'Moral +, relations +', effects: { morale: 8, rel: { friends: 10 }, stats: { charisma: 2 } }, text: 'Déguisé en mascotte adverse, tu gagnes le respect du vestiaire.' },
    { label: 'Refuser poliment', hint: 'Sang-froid +', effects: { stats: { composure: 2 }, rel: { friends: -5 } }, text: 'Tu poses tes limites dès le début. Certains respectent.' },
  ] });

def({ id: 'college_classes', stages: ['college'], speaker: 'narrator', title: 'Chargé de cours',
  text: 'Entre les entraînements et les matchs, les cours s’accumulent.',
  options: [
    { label: 'Assurer academiquement', hint: 'QI Foot +, flag études', effects: { stats: { footballIQ: 2 }, flag: 'goodStudent', morale: 3 }, text: 'Tu prépares ta reconversion dès maintenant. Intelligent.' },
    { label: 'Sécher quelques cours', hint: 'Repos +, risque académique', outcomes: [
      { p: 2, good: true, text: 'Personne ne remarque. Tu récupères du temps de sommeil.', effects: { health: 5, morale: 4 } },
      { p: 1, text: 'Convoqué par le coordinateur académique. Avertissement.', effects: { morale: -5, rel: { coach: -6 }, flag: 'academicWarning' } },
    ] },
  ] });

def({ id: 'college_depth_chart', stages: ['college'], speaker: 'coach', title: 'Le depth chart',
  text: 'La feuille de profondeur sort : tu es derrière un upperclassman.',
  options: [
    { label: 'Le défier à chaque entraînement', hint: 'Stats +, risque de tension', effects: { stats: { strength: 2, agility: 1 }, rel: { coach: 5, friends: -3 }, morale: 3 }, text: 'Vous vous poussez mutuellement vers le haut.' },
    { label: 'Apprendre de lui', hint: 'QI Foot +, sang-froid +', effects: { stats: { footballIQ: 3, composure: 1 }, rel: { friends: 5 } }, text: 'Un mentor inattendu. Ton jeu mûrit.' },
  ] });

def({ id: 'college_nil', stages: ['college'], speaker: 'sponsor', title: 'Opportunité NIL',
  text: 'Une marque locale te propose de payer de ton image (NIL).',
  options: [
    { label: 'Signer le contrat', hint: 'Argent +, temps -', effects: { cash: 1500, sponsor: { name: 'Marque locale', perWeek: 120, weeksLeft: 24 }, health: -2, stats: { reputation: 2 } }, text: 'Te voilà sponsorisé. Les séances photo s’enchaînent.' },
    { label: 'Négocier plus cher', hint: 'Charisme requis', outcomes: [
      { p: 2, good: true, text: 'Ils acceptent le double ! Ton agent improvisé est fier.', effects: { cash: 3000, stats: { charisma: 2, reputation: 3 } } },
      { p: 1, text: 'Ils se retirent. Tu n’as rien.', effects: { morale: -4 } },
    ], skill: 'charisma' },
    { label: 'Refuser, rester focus', hint: 'QI Foot +', effects: { stats: { footballIQ: 1 }, morale: 2 }, text: 'Pas de distraction. Le jeu d’abord.' },
  ] });

def({ id: 'college_scandal', stages: ['college'], speaker: 'media', title: 'Scandale au campus',
  text: 'Une photo compromettante de toi circule sur le campus.',
  options: [
    { label: 'Assumer et présenter des excuses', hint: 'Sang-froid +, réputation -', effects: { stats: { reputation: -4, composure: 3 }, morale: -4, rel: { coach: -4 } }, text: 'Des excuses sincères. Le vestiaire tourne la page.' },
    { label: 'Nier en bloc', hint: 'Risqué', outcomes: [
      { p: 1, good: true, text: 'L’histoire s’éteint d’elle-même.', effects: { stats: { composure: 1 } } },
      { p: 2, text: 'La vérité éclate. Suspension et réputation détruite.', effects: { stats: { reputation: -12 }, rel: { coach: -15 }, morale: -12, flag: 'scandal' } },
    ] },
  ] });

def({ id: 'college_agent', stages: ['college'], speaker: 'agent', title: 'Un agent s’intéresse à toi',
  text: (s) => `${s.player.npcs.agentName} te contacte : « Je vois un futur professionnel en toi. »`,
  options: [
    { label: 'Signer avec lui', hint: 'Relation agent +, contrats futurs +', effects: { rel: { agent: 25 }, flag: 'hasAgent', stats: { reputation: 2 } }, text: 'Un allié pour négocier tes futurs contrats.' },
    { label: 'Rester indépendant', hint: 'Indépendance +', effects: { stats: { composure: 2 }, rel: { agent: -10 } }, text: 'Tu gardes le contrôle. À tes risques et périls.' },
  ] });

def({ id: 'college_partner', stages: ['college'], speaker: 'partner', title: 'La relation se complique',
  text: (s) => { if (!s.player.npcs.partnerName) s.player.npcs.partnerName = partnerForPlayer(s).name; return `${s.player.npcs.partnerName} te demande si le football passera toujours avant votre relation.`; },
  options: [
    { label: 'Lui prouver qu’elle compte', hint: 'Relation ++, temps -', effects: { rel: { partner: 15 }, morale: 6, health: -2 }, text: 'Tu bloques du temps pour elle. Elle le rend bien.' },
    { label: 'Prioriser la saison', hint: 'Foot +, relation -', effects: { stats: { footballIQ: 1 }, rel: { partner: -15 }, morale: -4 }, text: 'Ta carrière d’abord. Elle le saura le jour du draft.' },
  ] });

def({ id: 'college_weight_coach', stages: ['college'], speaker: 'coach', title: 'Le coach de conditionnement',
  text: (s) => `« ${s.player.firstName}, ton poids n’est pas adapté à ton poste. On doit travailler. » (IMC ${bmi(s.player).toFixed(1)})`,
  options: [
    { label: 'Suivre son programme nutrition', hint: 'Poids vers l’idéal, santé +', run: (s) => {
      const [min, max] = idealBMIRange(s.player);
      const target = (min + max) / 2;
      const h = s.player.heightCm / 100;
      const targetWeight = target * h * h;
      const delta = Math.round((targetWeight - s.player.weightKg) * 10) / 10;
      return { text: `Objectif : ${targetWeight.toFixed(1)} kg. Tu t’y tiens sur plusieurs semaines.`, effects: { weight: clamp(delta, -4, 4), health: 5, stats: { endurance: 1 } } };
    } },
    { label: 'Faire à ta façon', hint: 'Moral +, poids inchangé', effects: { morale: 4, rel: { coach: -6 } }, text: 'Tu gardes tes habitudes. Le coach note dans son carnet.' },
  ] });

def({ id: 'college_rivalry', stages: ['college'], speaker: 'narrator', title: 'La grande rivalité universitaire',
  text: 'Le match de l’année approche : le stade sera noir de monde.',
  options: [
    { label: 'En faire un évènement personnel', hint: 'Réputation +, pression', effects: { stats: { reputation: 3 }, morale: 5, rel: { coach: 3 } }, text: 'Tu promises un grand match. Tout le campus en parle.' },
    { label: 'Rester dans ta bulle', hint: 'Sang-froid +, QI Foot +', effects: { stats: { composure: 2, footballIQ: 1 } }, text: 'Casque sur les oreilles, playbook en main. Rien ne te distrait.' },
  ] });

def({ id: 'nfl_rookie_week', stages: ['nfl'], speaker: 'narrator', title: 'Semaine de rookie',
  text: 'Les veterans te réservent un accueil « spécial » : porter leurs affaires et chanter au vestiaire.',
  options: [
    { label: 'Jouer le jeu avec humour', hint: 'Relations +, charisme +', effects: { rel: { friends: 12, coach: 4 }, stats: { charisma: 3 }, morale: 6 }, text: 'Ta prestation de chanteur devient légendaire au vestiaire.' },
    { label: 'Poser tes limites', hint: 'Sang-froid +', effects: { stats: { composure: 3 }, rel: { friends: -6 } }, text: 'Tu te fais respecter dès le jour un.' },
  ] });

def({ id: 'nfl_media_day', stages: ['nfl'], speaker: 'media', title: 'Media Day',
  text: 'Des dizaines de micros te tendus. Une question piège arrive.',
  options: [
    { label: 'Répondre avec humour', hint: 'Charisme +, réputation +', outcomes: [
      { p: 2, good: true, text: 'Ta vanne fait le tour du pays. Les fans t’adorent.', effects: { stats: { charisma: 3, reputation: 4 }, morale: 5 } },
      { p: 1, text: 'Ta blague tombe à plat. Silence gêné.', effects: { morale: -4, stats: { reputation: -2 } } },
    ], skill: 'charisma' },
    { label: 'Rester factuel et prudent', hint: 'Sang-froid +', effects: { stats: { composure: 2 }, morale: 1 }, text: 'Pas de vague. Les journalistes respectent ta sobriété.' },
  ] });

def({ id: 'nfl_mentor', stages: ['nfl'], speaker: 'coach', title: 'Un veteran prend ta main',
  text: 'Un veteran de 12 saisons te propose de te mentorer.',
  options: [
    { label: 'Accepter son aide', hint: 'QI Foot ++, sang-froid +', effects: { stats: { footballIQ: 4, composure: 2 }, rel: { coach: 6 }, potential: 2 }, text: 'Ses secrets de vestiaire valent de l’or. Ta carrière décolle.' },
    { label: 'Décliner, tu as ta méthode', hint: 'Indépendance', effects: { stats: { composure: 1 }, morale: 2 }, text: 'Tu traces ta route. Peut-être avec plus de détours.' },
  ] });

def({ id: 'nfl_sponsor', stages: ['nfl'], speaker: 'sponsor', title: 'Gros contrat de sponsoring',
  text: 'Une grande marque de sport te propose un contrat juteux.',
  options: [
    { label: 'Signer (image et autres)','hint': 'Argent ++, réputation +', cond: (s) => s.player.stats.reputation >= 40, effects: { cash: 100000, sponsor: { name: 'Grande marque de sport', perWeek: 4000, weeksLeft: 36 }, stats: { reputation: 3 }, health: -2 }, text: 'Te voilà figure de campagne nationale. Ton compte en banque sourit.' },
    { label: 'Exiger un contrat à ta valeur', hint: 'Charisme requis', outcomes: [
      { p: 2, good: true, text: 'Ils cèdent : contrat doublé et créatif libre.', effects: { cash: 250000, sponsor: { name: 'Grande marque (contrat star)', perWeek: 8000, weeksLeft: 36 }, stats: { reputation: 5, charisma: 2 } } },
      { p: 1, text: 'Ils passent à un autre joueur. Tu rests sans contrat.', effects: { morale: -5, stats: { reputation: -2 } } },
    ], skill: 'charisma' },
    { label: 'Refuser pour rester tranquille', hint: 'Moral +', effects: { morale: 5, health: 2 }, text: 'Moins d’argent, plus de paix. Un choix.' },
  ] });

def({ id: 'nfl_scandal', stages: ['nfl'], speaker: 'media', title: 'La presse te piste',
  text: 'Un journal people affirme t’avoir vu dans une situation compromettante.',
  options: [
    { label: 'Communiqué d’excuses immédiat', hint: 'Réputation -, sang-froid +', effects: { stats: { reputation: -5, composure: 3 }, morale: -5, cash: -20000 }, text: 'Crise gérée, facture de communication salée.' },
    { label: 'Contre-attaquer en justice', hint: 'Argent --, risqué', outcomes: [
      { p: 1, good: true, text: 'Le journal se rétracte. Victoire et réputation restaurée.', effects: { cash: -50000, stats: { reputation: 4, composure: 2 } } },
      { p: 2, text: 'Procès perdu et images supplémentaires. Désastre.', effects: { cash: -150000, stats: { reputation: -12 }, morale: -12, flag: 'scandal' } },
    ] },
  ] });

def({ id: 'nfl_weight', stages: ['nfl'], speaker: 'doctor', title: 'Bilan médical de mi-saison',
  text: (s) => `IMC ${bmi(s.player).toFixed(1)}, poids ${s.player.weightKg} kg. Le staff médical te fait un rapport détaillé.`,
  options: [
    { label: 'Suivre le plan du staff', hint: 'Poids ajusté, santé +', run: (s) => {
      const [min, max] = idealBMIRange(s.player);
      const targetWeight = ((min + max) / 2) * ((s.player.heightCm / 100) ** 2);
      const delta = Math.round((targetWeight - s.player.weightKg) * 10) / 10;
      return { text: `Direction ${targetWeight.toFixed(1)} kg. Diététicien et coach s’en occupent.`, effects: { weight: clamp(delta, -5, 5), health: 8, stats: { endurance: 2 } } };
    } },
    { label: 'Ignorer le rapport', hint: 'Risque santé et blessures', effects: { health: -6, morale: 3, rel: { coach: -5 } }, text: 'Tu fais le sourd. Ton corps gardera une trace de ce choix.' },
  ] });

def({ id: 'nfl_family', stages: ['nfl'], speaker: 'parents', title: 'Retour au pays',
  text: 'Ta famille veut te voir jouer « pour de vrai » dans ton stade d’enfance.',
  options: [
    { label: 'Organiser un match caritatif au pays', hint: 'Argent -, réputation +, famille +', effects: { cash: -30000, stats: { reputation: 5 }, rel: { parents: 15, friends: 8 }, morale: 10 }, text: 'Le stade de ton enfance est plein. Cercle bouclé, larmes incluses.' },
    { label: 'Rester concentré sur la saison', hint: 'Foot +, famille -', effects: { stats: { footballIQ: 1 }, rel: { parents: -10 }, morale: -3 }, text: 'Ta famille comprend, même si elle garde le silence.' },
  ] });

def({ id: 'nfl_marriage', stages: ['nfl'], speaker: 'partner', title: 'Une grande décision',
  text: (s) => { if (!s.player.npcs.partnerName) s.player.npcs.partnerName = partnerForPlayer(s).name; return `${s.player.npcs.partnerName} évoque l’idée de se marier et de fonder une famille.`; },
  options: [
    { label: 'Se marier et fonder une famille', hint: 'Relation ++, dépenses +', cond: (s) => s.player.relations.partner >= 40, run: (s) => {
      s.player.flags.married = true;
      return { text: 'Un mariage somptueux, une famille qui grandit. Ta vie change de dimension.', effects: { cash: -80000, morale: 15, rel: { partner: 25, parents: 10 }, lifestyle: 'luxueuse' } };
    } },
    { label: 'Repousser la décision', hint: 'Carrière d’abord', effects: { rel: { partner: -20 }, morale: -6, stats: { footballIQ: 1 } }, text: 'Pas maintenant. La question restera suspendue.' },
  ] });

def({ id: 'nfl_charity', stages: ['nfl'], speaker: 'self', title: 'Fondation caritative',
  text: 'Créer ta propre fondation pour aider les jeunes de ta ville natale ?',
  options: [
    { label: 'Oui, avec 50 000 $ de départ', hint: 'Réputation ++, moral +', cond: (s) => s.player.finances.cash >= 50000, effects: { cash: -50000, stats: { reputation: 8, charisma: 2 }, morale: 10, flag: 'foundation' }, text: 'Des gamins de ton quartier ont maintenant une équipe et un rêve.' },
    { label: 'Pas pour l’instant', hint: 'Argent conservé', effects: { morale: -2 }, text: 'Peut-être plus tard, quand ta carrière sera terminée.' },
  ] });

def({ id: 'nfl_holdout', stages: ['nfl'], speaker: 'agent', title: 'Négociation de contrat',
  text: (s) => `${s.player.npcs.agentName} te propose de faire pression pour un meilleur contrat.`,
  options: [
    { label: 'Suivre ton agent (menace de hold-out)', hint: 'Contrat +, risque', outcomes: [
      { p: 2, good: true, text: 'La franchise cède. Nouveau contrat plus gras.', effects: { cash: 200000, stats: { reputation: 3 }, rel: { agent: 10, coach: -8 } } },
      { p: 1, text: 'La franchise ne plie pas. Amende et mauvais sang.', effects: { cash: -100000, rel: { coach: -15, agent: -5 }, stats: { reputation: -4 } } },
    ] },
    { label: 'Rester loyal à l’équipe', hint: 'Coach +, moral +', effects: { rel: { coach: 12, agent: -5 }, morale: 5, stats: { composure: 2 } }, text: 'Le vestiaire respecte ta loyauté.' },
  ] });

def({ id: 'retire_body', stages: ['retired', 'reconversion'], speaker: 'doctor', title: 'Le corps d’après-carrière',
  text: 'Finis les entraînements quotidiens. Ton corps change, ton poids aussi.',
  options: [
    { label: 'Garder un programme de sport', hint: 'Poids stable, santé +', effects: { health: 8, weight: -1, flag: 'trainingRetired', morale: 4 }, text: 'Trois séances par semaine. Tu restes en forme pour tes vieux jours.' },
    { label: 'Profiter de la vie sans compter', hint: 'Moral +, poids ++', effects: { morale: 8, weight: 2.5, health: -5 }, text: 'Burgers et canapé. Le fame « dad body » s’installe.' },
  ] });

def({ id: 'retire_family', stages: ['retired', 'reconversion'], speaker: 'partner', title: 'Du temps pour la famille',
  text: 'Tu as enfin du temps. Ta famille aimerait en profiter.',
  options: [
    { label: 'Grandes vacances en famille', hint: 'Argent -, moral ++', effects: { cash: -20000, morale: 12, rel: { partner: 12, parents: 8, friends: 5 } }, text: 'Des souvenirs plein la tête. Ça n’a pas de prix. Presque.' },
    { label: 'Investir dans ton avenir', hint: 'Argent +', effects: { cash: 5000, morale: -3, rel: { partner: -6 } }, text: 'Tu travailles ton dossier pendant que les autres partent.' },
  ] });

def({ id: 'retire_health_scare', stages: ['retired', 'reconversion'], speaker: 'doctor', title: 'Alerte santé',
  text: 'Les années de contacts laissent des traces. Un examen révèle un point fragile.',
  options: [
    { label: 'Suivre le traitement complet', hint: 'Argent -, santé ++', effects: { cash: -30000, health: 15, morale: -4 }, text: 'Des mois de soins. Tu ressors plus fort et plus sage.' },
    { label: 'Négliger les symptômes', hint: 'Risqué', outcomes: [
      { p: 1, good: true, text: 'Rien de grave, finalement. Quelle chance.', effects: { health: -5 } },
      { p: 2, text: 'Ça s’aggrave. Hospitalisation et long arrêt.', effects: { health: -25, cash: -60000, morale: -15, flag: 'healthIssues' } },
    ] },
  ] });

def({ id: 'retire_book', stages: ['retired', 'reconversion'], speaker: 'agent', title: 'Un livre sur ta vie',
  text: 'Un éditeur te propose d’écrire ton autobiographie.',
  options: [
    { label: 'Écrire sans filtre', hint: 'Argent +, réputation risque', outcomes: [
      { p: 2, good: true, text: 'Best-seller. Tout le monde parle de ton franc-parler.', effects: { cash: 120000, stats: { reputation: 5, charisma: 2 } } },
      { p: 1, text: 'Des anciens coéquipiers se sentent trahis. Procès et bad buzz.', effects: { cash: 20000, stats: { reputation: -8 }, rel: { friends: -15 }, morale: -8 } },
    ] },
    { label: 'Refuser, garder tes secrets', hint: 'Paix +', effects: { morale: 5, rel: { friends: 5 } }, text: 'Certaines histoires restent au vestiaire.' },
  ] });

def({ id: 'retire_look', stages: ['retired', 'reconversion'], speaker: 'self', title: 'Nouveau chapitre, nouveau look',
  text: 'Et si tu changeais de style pour ta nouvelle vie ?',
  options: [
    { label: 'Refonte complète (500 $)', hint: 'Charisme +, nouveau style', cond: (s) => s.player.finances.cash >= 500, run: (s) => {
      s.player.appearance.outfit = 'classique';
      s.player.appearance.hairStyle = pick(s, ['court', 'buzz', 'long']);
      return { text: 'Nouvelle coupe, nouvelles tenues. Tu te sens renaître.', effects: { cash: -500, stats: { charisma: 3 }, morale: 6 } };
    } },
    { label: 'Garder ton style de joueur', hint: 'Authenticité +', effects: { morale: 4, stats: { composure: 1 } }, text: 'Le survêtement reste ton uniforme. Assumés.' },
  ] });

def({ id: 'reconversion_year', stages: ['retired', 'reconversion'], offseason: true, once: false, speaker: 'narrator', title: 'Une année de reconversion',
  text: (s) => `Ta nouvelle vie de ${s.player.retirement?.path || 'retraité'} continue. Que fais-tu cette année ?`,
  options: [
    { label: 'Investir dans un projet', hint: 'Risqué, gros gain possible', outcomes: [
      { p: 1, good: true, text: 'Ton investissement porte ses fruits !', effects: { cash: 80000, morale: 8 } },
      { p: 2, text: 'Le projet coule. Pertes sèches.', effects: { cash: -40000, morale: -8 } },
    ] },
    { label: 'Profiter tranquillement', hint: 'Moral +, santé +', effects: { morale: 6, health: 4, weight: 0.6 }, text: 'Golf, famille, siestes. La dolce vita.' },
    { label: 'Travailler dur sur ta reconversion', hint: 'Argent +, fatigue', effects: { cash: 25000, health: -3, morale: -2, stats: { charisma: 1 } }, text: 'Tu bâtis patiemment ta deuxième carrière.' },
  ] });

const DYNAMIC = {
  position_choice: (s) => {
    const p = s.player;
    const early = ['junior', 'middle'].includes(p.stage);
    return {
      id: 'position_choice', offseason: true, speaker: 'coach',
      title: early ? 'Choisis ta filière dès les premiers entraîns' : 'Choix de ton poste',
      text: `Toutes les filières sont affichées, sans tirage au sort. Les options avec « / » sont hybrides : selon la filière, tu choisiras ton poste à l’université ou en NFL. WR/CB et WR/safety permettent aussi de confirmer un double rôle en NFL. Ta taille actuelle : ${p.heightCm} cm.`,
      options: POSITION_TRACKS.map((track) => {
        const side = POSITION_SIDES[track.side];
        const positions = track.options.map((id) => getPosition(id));
        const minHeight = Math.min(...positions.map((pos) => pos.minHeight));
        const maxHeight = Math.max(...positions.map((pos) => pos.maxHeight));
        const fit = p.heightCm >= minHeight - 12 && p.heightCm <= maxHeight + 12 ? 'Physique compatible' : 'Défi physique, mais possible';
        const hybrid = track.options.length > 1;
        return {
          id: track.id,
          label: `${side.icon} ${side.label} — ${track.name}${hybrid ? ' (hybride)' : ''}`,
          hint: `${track.desc} Postes : ${positions.map((pos) => pos.name).join(' / ')}. ${fit}.`,
          run: (st) => {
            st.player.position = track.options[0];
            st.player.positionOptions = hybrid ? [...track.options] : [];
            st.player.positionTrack = track.id;
            st.player.flags.positionChosen = true;
            st.player.flags.positionSpecialized = !hybrid;
            st.player.flags.twoWayConfirmed = false;
            addHistory(st, hybrid ? `Filière hybride choisie : ${track.name}. ${positionRuleText(track)}` : `Poste choisi : ${positions[0].name}.`);
            return {
              text: hybrid
                ? `Tu commences en ${track.name}. Tu pourras jouer ${positions.map((pos) => pos.name).join(' ou ')}. ${positionRuleText(track)}`
                : `Tu es maintenant annoncé comme ${positions[0].name}. Le coach adapte ton entraînement à ce poste.`,
              effects: { morale: 5, rel: { coach: 5 } },
            };
          },
        };
      }),
    };
  },

  position_specialization: (s) => {
    const p = s.player;
    const track = getPositionTrack(p.positionTrack);
    const positions = (p.positionOptions || []).map((id) => getPosition(id)).filter(Boolean);
    const rule = track?.specialization || 'college';
    const optionalDouble = rule === 'nflOptional' && p.stage === 'nfl';
    const baseOptions = positions.map((pos) => ({
      id: pos.id,
      label: `${pos.name} (${pos.id})`,
      hint: `${pos.desc} Poids idéal : IMC ${pos.idealBMI[0]}-${pos.idealBMI[1]}.`,
      run: (st) => {
        st.player.position = pos.id;
        st.player.positionOptions = [];
        st.player.flags.positionSpecialized = true;
        st.player.flags.twoWayConfirmed = false;
        addHistory(st, `Poste définitif choisi à ${st.player.age} ans : ${pos.name}.`);
        return { text: `C’est décidé : tu seras ${pos.name}. Ta filière hybride est terminée et ton entraînement est maintenant spécialisé.`, effects: { morale: 4, rel: { coach: 3 } } };
      },
    }));
    const doubleOption = optionalDouble ? [{
      id: 'BOTH',
      label: '⚡ Garder les deux postes en NFL',
      hint: `Confirmer le double rôle ${positions.map((pos) => pos.name).join(' / ')} et jouer en attaque comme en défense.`,
      run: (st) => {
        st.player.flags.twoWayConfirmed = true;
        st.player.flags.positionSpecialized = false;
        addHistory(st, `Double rôle confirmé en NFL : ${positions.map((pos) => pos.name).join(' / ')}.`);
        return { text: `Tu confirmes ton double rôle ${positions.map((pos) => pos.name).join(' / ')}. Tu joueras en attaque et en défense en NFL.`, effects: { morale: 6, stats: { reputation: 3 }, rel: { coach: 3 } } };
      },
    }] : [];
    return {
      id: 'position_specialization', offseason: true, speaker: 'coach',
      title: optionalDouble ? 'Double rôle ou poste unique en NFL ?' : rule === 'nfl' ? 'Choix obligatoire pour la NFL' : 'Choisis ton poste définitif',
      text: optionalDouble
        ? `Tu as joué en ${track?.name || 'filière hybride'}. Pour la NFL, tu peux confirmer les deux postes ou n’en garder qu’un. Que décides-tu ?`
        : `Tu as joué en ${track?.name || 'filière hybride'}. ${positionRuleText(track)} Quel poste veux-tu garder ?`,
      options: [...doubleOption, ...baseOptions],
    };
  },

  college_choice: (s) => {
    const p = s.player;
    const offers = p.offers.slice(0, 5);
    return {
      id: 'college_choice', offseason: true, speaker: 'coach', title: 'Ton choix d’université',
      text: `Tes ${computeStars(s)} étoiles ont attiré ${offers.length} offre(s). Où iras-tu écrire la suite ?`,
      options: [
        ...offers.map((o) => {
          const c = getCollege(o.collegeId);
          return {
            label: `${c.short} (${c.conf})`,
            hint: `${c.name} — ${c.city}, ${c.state} · Prestige ${c.prestige}/5 · ${o.scholarship ? 'Bourse complète + NIL' : 'Walk-on sans bourse'}`,
            run: (st) => { commitToCollege(st, o.collegeId, o.scholarship); return { text: `Tu t’engages avec ${c.short}. ${o.scholarship ? 'Bourse et NIL à la clé.' : 'Tu devras prouver ta valeur sans filet.'}` }; },
          };
        }),
        { label: 'Décliner toutes les offres', hint: 'Tenter ta chance en walk-on ou arrêter', run: (st) => {
          st.player.offers = [];
          st.player.flags.forceWalkon = true;
          return { text: 'Tu declines. Un pari risqué : walk-on ou fin du rêve.', effects: { morale: -5 } };
        } },
      ],
    };
  },

  walkon_choice: (s) => ({
    id: 'walkon_choice', offseason: true, speaker: 'parents', title: 'Aucune bourse… et maintenant ?',
    text: 'Pas d’offre de bourse. Tu peux tenter un walk-on dans une petite université, ou raccrocher.',
    options: [
      { label: 'Tenter un walk-on', hint: 'Dépend de ta note globale', run: (st) => {
        const ov = overall(st.player);
        if (chance(st, clamp(0.15 + ov / 140, 0.1, 0.85))) {
          const small = pick(st, COLLEGES.filter((c) => c.prestige <= 2));
          commitToCollege(st, small.id, false);
          st.player.flags.walkonDone = true;
          return { text: `${small.short} te donne ta chance comme walk-on. Tout reste à prouver !`, effects: { morale: 8 } };
        }
        st.player.flags.walkonFails = (st.player.flags.walkonFails || 0) + 1;
        if (st.player.flags.walkonFails >= 2) {
          applyRetirement(st, 'sans équipe, rêve brisé');
          st.player.flags.walkonDone = true;
          return { text: 'Deuxième refus. Tu raccroches les crampons, le cœur lourd.', effects: { morale: -20 } };
        }
        return { text: 'Refus. Tu retenteras l’an prochain, plus fort.', effects: { morale: -10, stats: { composure: 2 } } };
      } },
      { label: 'Raccrocher les crampons', hint: 'Terminer ta carrière sportive', run: (st) => {
        applyRetirement(st, 'choix personnel précoce');
        st.player.flags.walkonDone = true;
        return { text: 'Tu ranges ton casque. Une autre vie commence.', effects: { morale: -10 } };
      } },
    ],
  }),

  declare_draft: (s) => {
    const forced = age(s) + 1 >= 23;
    return {
      id: 'declare_draft', offseason: true, speaker: 'agent', title: 'Déclaration à la draft NFL',
      text: forced ? 'Ta dernière année d’éligibilité : tu dois te déclarer à la draft.' : 'Tu as au moins 3 saisons universitaires. Te déclarer à la draft NFL ?',
      options: [
        { label: 'Se déclarer à la draft', hint: 'Combine puis draft', run: (st) => { st.player.flags.declaredDraft = true; return { text: 'Déclaration envoyée. Direction le combine !', effects: { morale: 6 } }; } },
        ...(!forced ? [{ label: 'Retourner à l’université', hint: 'Encore une saison pour progresser', run: (st) => { st.player.flags.returnedCollege = true; return { text: 'Tu rempiles pour une saison. Tes stats peuvent encore monter.', effects: { morale: 3, rel: { coach: 5 } } }; } }] : []),
      ],
    };
  },

  combine: (s) => ({
    id: 'combine', offseason: true, speaker: 'narrator', title: 'NFL Combine',
    text: 'Sprints, développé couché, interviews : tout se joue sur quelques jours. Sur quoi mises-tu ?',
    options: [
      { label: 'Vitesse et agilité', hint: 'Basé sur Vitesse/Agilité', run: (st) => {
        const score = clamp(Math.round(6 + effectiveStat(st.player, 'speed') * 0.12 + effectiveStat(st.player, 'agility') * 0.06 + rand(st, -2, 2)), 0, 20);
        st.player.flags.combineScore = score; st.player.flags.combineDone = true;
        return { text: `Tes chronos : note de combine ${score}/20.`, effects: { health: -5 } };
      } },
      { label: 'Force brute', hint: 'Basé sur Force', run: (st) => {
        const score = clamp(Math.round(6 + effectiveStat(st.player, 'strength') * 0.18 + rand(st, -2, 2)), 0, 20);
        st.player.flags.combineScore = score; st.player.flags.combineDone = true;
        return { text: `Développé couché monumental : note ${score}/20.`, effects: { health: -4 } };
      } },
      { label: 'Interviews et tests psychologiques', hint: 'Basé sur Charisme/Sang-froid', run: (st) => {
        const score = clamp(Math.round(6 + st.player.stats.charisma * 0.1 + st.player.stats.composure * 0.08 + rand(st, -2, 2)), 0, 20);
        st.player.flags.combineScore = score; st.player.flags.combineDone = true;
        return { text: `Entretiens maîtrisés : note ${score}/20.`, effects: { stats: { composure: 2 } } };
      } },
    ],
  }),

  draft_day: (s) => ({
    id: 'draft_day', offseason: true, speaker: 'narrator', title: 'Soirée de la draft NFL',
    text: 'Des millions de téléspectateurs. Ton téléphone est posé devant toi. Prêt ?',
    options: [{ label: 'Voir le résultat', hint: 'Ton destin se joue', run: (st) => {
      const d = runDraft(st);
      st.player.flags.draftDone = true;
      if (d.round) {
        const t = getTeam(d.teamId);
        return { text: `Tour ${d.round}, pick n°${d.pick} : ${teamFullName(t)} t’appelle ! Contrat de ${d.salary.toLocaleString('fr-FR')} $/an.`, effects: { morale: 15 } };
      }
      return { text: `Ton nom n’est pas appelé… Non drafté (score ${d.score}). Une porte se ferme, une autre s’ouvre ?`, effects: { morale: -15 } };
    } }],
  }),

  undrafted: (s) => ({
    id: 'undrafted', offseason: true, speaker: 'agent', title: 'Non drafté : et maintenant ?',
    text: 'Des équipes cherchent des agents libres. Tu peux signer un petit contrat, retourner à l’université ou arrêter.',
    options: [
      { label: 'Signer comme agent libre non drafté', hint: 'Petit contrat, tout à prouver', run: (st) => { signUndrafted(st); return { text: 'Une équipe te donne ta chance. Le vestiaire le plus difficile à intégrer.' }; } },
      ...(age(s) < 23 ? [{ label: 'Retourner à l’université', hint: 'Reprendre ta saison', run: (st) => { st.player.flags.returnedCollege = true; return { text: 'Tu retournes au campus. Un goût d’inachevé, mais une chance de rebondir.', effects: { morale: -3 } }; } }] : []),
      { label: 'Arrêter le football', hint: 'Fin de carrière', run: (st) => { applyRetirement(st, 'non drafté, abandon'); return { text: 'Tu tournes la page du football professionnel.', effects: { morale: -15 } }; } },
    ],
  }),

  contract_end: (s) => {
    const p = s.player;
    const current = p.team ? getTeam(p.team.id) : null;
    const ext = extensionOffer(s);
    const market = marketOffer(s);
    const marketTeam = getTeam(market.teamId);
    return {
      id: 'contract_end', offseason: true, speaker: 'agent', title: 'Fin de contrat',
      text: `Ton contrat arrive à terme. ${p.npcs.agentName} a deux propositions sur la table.`,
      options: [
        { label: `Prolonger avec ${current ? teamFullName(current) : 'ton équipe'}`, hint: `${ext.salary.toLocaleString('fr-FR')} $/an sur ${ext.years} ans`, run: (st) => {
          signNflContract(st, current, ext.salary, ext.years);
          return { text: `Tu resigne pour ${ext.salary.toLocaleString('fr-FR')} $/an. La continuité paie.` };
        } },
        { label: `Signer avec ${teamFullName(marketTeam)}`, hint: `${market.salary.toLocaleString('fr-FR')} $/an sur ${market.years} ans · Prestige ${marketTeam.prestige}/5`, run: (st) => {
          signNflContract(st, marketTeam, market.salary, market.years);
          return { text: `Nouveau départ à ${marketTeam.city}. Un pari sur ta valeur.` };
        } },
        { label: 'Prendre sa retraite', hint: 'Terminer ta carrière NFL', run: (st) => { applyRetirement(st, 'fin de contrat'); return { text: 'Tu accroches ton casque au clou. Merci pour les souvenirs.' }; } },
      ],
    };
  },

  retirement_choice: (s) => ({
    id: 'retirement_choice', offseason: true, speaker: 'parents', title: 'Et si c’était l’année de trop ?',
    text: (st) => `${st.player.firstName}, à ${age(st)} ans, ton corps te parle. Continuer ou raccrocher ?`,
    options: [
      { label: 'Continuer à jouer', hint: 'Encore une saison', run: (st) => ({ text: 'Tu rempiles. La flamme brûle encore.', effects: { morale: 4 } }) },
      { label: 'Prendre sa retraite', hint: 'Passer à autre chose', run: (st) => { applyRetirement(st, 'choix personnel'); return { text: 'Decision mûrie : tu raccroches. Ta deuxième vie commence.' }; } },
    ],
  }),

  forced_retirement: (s) => ({
    id: 'forced_retirement', offseason: true, speaker: 'doctor', title: 'Le staff te dit stop',
    text: 'À cet âge et avec ce passif de blessures, continuer serait dangereux. La retraite est imposée.',
    options: [{ label: 'Accepter avec gratitude', hint: 'La sagesse gagne', run: (st) => { applyRetirement(st, 'âge et blessures'); return { text: 'Tu sors par la grande porte, préservé. Ta famille te remercie.', effects: { health: 10, morale: 3 } }; } }],
  }),

  reconversion_path: (s) => ({
    id: 'reconversion_path', offseason: true, speaker: 'self', title: 'Quelle deuxième carrière ?',
    text: 'Le football est derrière toi. Quel chemin veux-tu tracer maintenant ?',
    options: [
      { label: 'Commentateur sportif TV', hint: 'Revenus médias, réputation', run: (st) => {
        st.player.retirement.path = 'commentateur TV'; st.player.stage = 'reconversion';
        st.player.sponsors.push({ name: 'Chaîne de sport', perWeek: 2500, weeksLeft: 9999 });
        return { text: 'Micro en main, tu analyses les matchs le dimanche. Les téléspectateurs t’écoutent.', effects: { stats: { charisma: 3, reputation: 3 }, morale: 8 } };
      } },
      { label: 'Devenir coach', hint: 'Transmettre, revenus stables', run: (st) => {
        st.player.retirement.path = 'coach'; st.player.stage = 'reconversion';
        st.player.sponsors.push({ name: 'Programme de coaching', perWeek: 1800, weeksLeft: 9999 });
        return { text: 'Tu transmets ta science du jeu à une nouvelle génération.', effects: { stats: { footballIQ: 2 }, morale: 8, rel: { coach: 10 } } };
      } },
      { label: 'Te lancer en business', hint: 'Risqué, gros gains possibles', run: (st) => {
        st.player.retirement.path = 'business'; st.player.stage = 'reconversion';
        return { text: 'Tu investies dans tes propres projets. Ça peut rapporter gros… ou tout perdre.', effects: { cash: -20000, morale: 5, flag: 'businessRisk' } };
      } },
      { label: 'Devenir agent de joueurs', hint: 'Utiliser ton réseau', run: (st) => {
        st.player.retirement.path = 'agent de joueurs'; st.player.stage = 'reconversion';
        st.player.sponsors.push({ name: 'Cabinet d’agents', perWeek: 2200, weeksLeft: 9999 });
        return { text: 'Ton carnet d’adresses devient ton outil de travail.', effects: { stats: { charisma: 2 }, rel: { agent: 10 }, morale: 6 } };
      } },
    ],
  }),

  npc_intro: (s) => {
    const role = s.pendingEvent?.data?.role || 'coach';
    const identity = resolveIdentity(s, role) || { name: s.player.npcs.coachName, age: 45, description: '' };
    const relKey = { coach: 'coach', agent: 'agent', partner: 'partner', rival: 'rival' }[role] || 'friends';
    const roleLabel = { coach: 'ton coach', agent: 'ton agent', partner: 'ta partenaire', rival: 'ton rival' }[role] || 'une nouvelle rencontre';
    const speakerKey = ['coach', 'agent', 'partner', 'rival'].includes(role) ? role : 'self';
    return {
      id: 'npc_intro', speaker: speakerKey, title: `Première rencontre : ${identity.name}`,
      text: `${identity.name}, ${identity.age} ans.\n${identity.description || ''}\n\nC’est ${roleLabel}. Cette personne va compter dans ta vie.`,
      options: [{
        label: 'Faire connaissance', hint: 'Relation +5, moral +2',
        effects: { rel: { [relKey]: 5 }, morale: 2 },
        text: `Tu fais connaissance avec ${identity.name}. Le courant passe plutôt bien.`,
      }],
    };
  },

  hof_vote: (s) => ({
    id: 'hof_vote', offseason: true, speaker: 'narrator', title: 'Vote du Hall of Fame',
    text: 'Cinq ans après ta retraite, le comité se prononce sur ton héritage.',
    options: [{ label: 'Découvrir le verdict', hint: 'Immortalité ou oubli ?', run: (st) => {
      const r = computeHOF(st);
      return { text: r.inducted ? '🏛️ TU ES ÉLU AU PRO FOOTBALL HALL OF FAME ! Ton buste rejoint les légendes.' : `Non élu cette année (score ${r.score}). Ton héritage reste celui des fans.` };
    } }],
  }),

  life_end: (s) => ({
    id: 'life_end', offseason: true, speaker: 'narrator', title: 'Le bilan d’une vie',
    text: 'Ta route touche à sa fin. Il est temps de regarder dans le rétroviseur.',
    options: [{ label: 'Découvrir ton héritage', hint: 'Note finale et points legacy', run: (st) => {
      const l = computeLegacy(st);
      return { text: `Héritage : ${l.title} — rang ${l.grade}, score ${l.score}. Points legacy gagnés : ${l.points}.` };
    } }],
  }),
};

export function drawEvent(state) {
  const p = state.player;
  const pool = STATIC.filter((d) => !d.offseason
    && (d.stages.includes(p.stage) || d.stages.includes('any'))
    && (d.once === false || !p.flags[`ev_${d.id}`])
    && (!d.cond || d.cond(state)));
  const chosen = pickWeighted(state, pool, (d) => d.weight ?? 1);
  return chosen ? { id: chosen.id } : null;
}

export function drawChildhoodEvent(state) {
  const p = state.player;
  const pool = STATIC.filter((d) => d.stages.includes('childhood') && !p.flags[`ev_${d.id}`]);
  const chosen = pickWeighted(state, pool, () => 1);
  return chosen ? { id: chosen.id } : null;
}

function getDef(state, id) {
  if (DYNAMIC[id]) return DYNAMIC[id](state);
  return STATIC_MAP[id] || null;
}

export function getEventView(state) {
  if (!state.pendingEvent) return null;
  const d = getDef(state, state.pendingEvent.id);
  if (!d) return null;
  const speaker = (SPEAKERS[d.speaker] || SPEAKERS.narrator)(state);
  const options = d.options.filter((o) => !o.cond || o.cond(state));
  return {
    id: d.id,
    data: state.pendingEvent.data || null,
    title: typeof d.title === 'function' ? d.title(state) : d.title,
    text: typeof d.text === 'function' ? d.text(state) : d.text,
    speaker,
    options: options.map((o) => ({ id: o.id || '', label: o.label, hint: o.hint || '' })),
  };
}

export function resolveEventOption(state, optionIndex) {
  const p = state.player;
  const d = getDef(state, state.pendingEvent.id);
  if (!d) { state.pendingEvent = null; return; }
  const options = d.options.filter((o) => !o.cond || o.cond(state));
  const option = options[optionIndex];
  if (!option) return;
  let text = '';
  let summary = [];

  if (option.run) {
    const res = option.run(state) || {};
    text = res.text || option.label;
    if (res.effects) summary = applyEffects(state, res.effects);
  } else if (option.outcomes) {
    const weights = option.outcomes.map((o) => {
      let w = o.p ?? 1;
      if (option.skill) {
        const st = effectiveStat(p, option.skill);
        w *= clamp(1 + (st - 50) * 0.012 * (o.good ? 1 : -1), 0.15, 3);
      }
      return w;
    });
    let roll = rand(state, 0, weights.reduce((a, b) => a + b, 0));
    let chosen = option.outcomes[0];
    for (let i = 0; i < option.outcomes.length; i++) { roll -= weights[i]; if (roll <= 0) { chosen = option.outcomes[i]; break; } }
    text = chosen.text;
    summary = applyEffects(state, chosen.effects);
  } else {
    text = typeof option.text === 'function' ? option.text(state) : (option.text || option.label);
    summary = applyEffects(state, option.effects);
  }

  if (d.once !== false && STATIC_MAP[d.id]) p.flags[`ev_${d.id}`] = true;
  addHistory(state, `${d.title} — ${text}`);

  let next = 'match';
  if (p.stage === 'childhood') next = 'childhood';
  else if (d.offseason || state.offseasonQueue.length > 0) next = 'offseason';
  if (d.id === 'npc_intro' && state.introReturnNext) { next = state.introReturnNext; state.introReturnNext = null; }
  if (['position_choice', 'position_specialization'].includes(d.id) && state.positionReturnNext) { next = state.positionReturnNext; state.positionReturnNext = null; }
  if (p.legacy) next = 'end';

  state.pendingResult = { title: d.title, text, summary, next };
  state.pendingEvent = null;
  state.phase = 'result';
}
