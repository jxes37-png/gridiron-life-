import { SKIN_TONES, HAIR_COLORS, OUTFITS } from '../data/names.js';
import { bmi } from '../core/physical.js';
import { clamp } from '../core/rng.js';

const W = 56;
const H = 72;
const SCALE = 3;

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function hairColorFor(player) {
  const a = player.appearance;
  const flashy = ['bleu', 'rose', 'vert'].includes(a.hairColor);
  if (player.age >= 45 && !flashy) return '#9a9a9a';
  return HAIR_COLORS.find((c) => c.id === a.hairColor)?.color || '#1b1b1b';
}

function drawHair(ctx, player, cx, top) {
  const style = player.appearance.hairStyle;
  const color = hairColorFor(player);
  if (style === 'chauve') return;
  if (style === 'buzz') { rect(ctx, cx - 6, top - 1, 12, 2, color); return; }
  if (style === 'court') { rect(ctx, cx - 6, top - 2, 12, 4, color); rect(ctx, cx - 6, top, 2, 3, color); rect(ctx, cx + 4, top, 2, 3, color); return; }
  if (style === 'afro') { rect(ctx, cx - 8, top - 5, 16, 8, color); rect(ctx, cx - 8, top - 1, 3, 6, color); rect(ctx, cx + 5, top - 1, 3, 6, color); return; }
  if (style === 'tresses' || style === 'locks') {
    rect(ctx, cx - 6, top - 2, 12, 4, color);
    for (let i = -6; i <= 4; i += 3) rect(ctx, cx + i, top, 2, style === 'locks' ? 16 : 12, color);
    return;
  }
  if (style === 'long') { rect(ctx, cx - 7, top - 2, 14, 5, color); rect(ctx, cx - 7, top, 3, 18, color); rect(ctx, cx + 4, top, 3, 18, color); return; }
  if (style === 'mohawk') { rect(ctx, cx - 2, top - 7, 4, 9, color); rect(ctx, cx - 6, top, 12, 2, color); }
}

function drawBeard(ctx, player, cx, top) {
  const beard = player.appearance.beard;
  const color = hairColorFor(player);
  if (beard === 'aucune') return;
  if (beard === 'boucle') { rect(ctx, cx - 5, top + 9, 10, 4, color + '88'); return; }
  if (beard === 'complete') { rect(ctx, cx - 6, top + 7, 12, 7, color); rect(ctx, cx - 4, top + 6, 8, 2, color); return; }
  if (beard === 'moustache') { rect(ctx, cx - 3, top + 8, 6, 1, color); return; }
  if (beard === 'bouc') { rect(ctx, cx - 2, top + 10, 4, 4, color); rect(ctx, cx - 3, top + 8, 6, 1, color); }
}

function drawTattoo(ctx, player, armX, armY) {
  const t = player.appearance.tattoo;
  if (!t) return;
  const zones = { 'bras-droit': [armX, armY], 'bras-gauche': [W - armX - 4, armY], epaule: [armX, armY - 4], torse: [W / 2 - 2, armY + 4], cou: [W / 2 - 2, 24] };
  const [x, y] = zones[t.zone] || zones['bras-droit'];
  const ink = '#20242c';
  switch (t.motif) {
    case 'etoile': rect(ctx, x + 1, y, 1, 5, ink); rect(ctx, x, y + 2, 4, 1, ink); break;
    case 'couronne': rect(ctx, x, y + 2, 5, 2, ink); rect(ctx, x, y, 1, 2, ink); rect(ctx, x + 2, y, 1, 2, ink); rect(ctx, x + 4, y, 1, 2, ink); break;
    case 'serpent': rect(ctx, x, y, 2, 1, ink); rect(ctx, x + 2, y + 1, 2, 1, ink); rect(ctx, x, y + 2, 2, 1, ink); rect(ctx, x + 2, y + 3, 2, 1, ink); break;
    case 'loup': rect(ctx, x, y + 1, 4, 3, ink); rect(ctx, x, y, 1, 1, ink); rect(ctx, x + 3, y, 1, 1, ink); break;
    case 'couronne-epines': rect(ctx, x, y + 1, 5, 1, ink); rect(ctx, x + 1, y, 1, 4, ink); rect(ctx, x + 3, y, 1, 4, ink); break;
    case 'nom-ville': rect(ctx, x, y, 5, 1, ink); rect(ctx, x, y + 2, 4, 1, ink); rect(ctx, x, y + 4, 5, 1, ink); break;
    case 'croix': rect(ctx, x + 2, y, 1, 5, ink); rect(ctx, x, y + 2, 5, 1, ink); break;
    case 'jauge': rect(ctx, x, y, 1, 5, ink); rect(ctx, x + 2, y + 1, 1, 3, ink); rect(ctx, x + 4, y, 1, 5, ink); break;
    default: rect(ctx, x + 1, y + 1, 2, 2, ink);
  }
}

export function drawAvatar(canvas, player, opts = {}) {
  const ctx = canvas.getContext('2d');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);

  const skin = SKIN_TONES.find((s) => s.id === player.skinTone)?.color || '#d9a066';
  const build = clamp((bmi(player) - 16) / 16, 0, 1.3);
  const heightScale = clamp(player.heightCm / 185, 0.7, 1.2);
  const jersey = opts.jersey && player.team;
  const outfit = OUTFITS.find((o) => o.id === player.appearance.outfit);
  const mainColor = jersey ? player.team.colors[0] : (outfit?.color || '#3a3f4b');
  const secondColor = jersey ? player.team.colors[1] : '#e6edf3';
  const cx = W / 2;
  const torsoW = Math.round(16 + build * 12);
  const torsoY = 28;
  const torsoH = Math.round(20 * heightScale);
  const legY = torsoY + torsoH;
  const legH = Math.round(66 - legY);
  const armW = 4 + Math.round(build * 2);
  const armY = torsoY + 2;

  rect(ctx, cx - 6, legY, 5, legH, '#23283a');
  rect(ctx, cx + 1, legY, 5, legH, '#23283a');
  rect(ctx, cx - 7, legY + legH - 2, 6, 3, '#111111');
  rect(ctx, cx + 1, legY + legH - 2, 6, 3, '#111111');

  rect(ctx, cx - torsoW / 2, torsoY, torsoW, torsoH, mainColor);
  if (jersey) {
    rect(ctx, cx - torsoW / 2, torsoY, torsoW, 3, secondColor);
    rect(ctx, cx - 1, torsoY + 5, 2, torsoH - 7, secondColor);
    ctx.fillStyle = secondColor;
    ctx.font = '7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(player.position || '', cx, torsoY + 15);
  } else if (player.appearance.outfit === 'luxe') {
    rect(ctx, cx - 1, torsoY, 2, torsoH, secondColor);
    rect(ctx, cx - 3, torsoY, 6, 4, '#f5f5f5');
  }

  const leftArmX = cx - torsoW / 2 - armW;
  const rightArmX = cx + torsoW / 2;
  rect(ctx, leftArmX, armY, armW, torsoH - 4, mainColor);
  rect(ctx, rightArmX, armY, armW, torsoH - 4, mainColor);
  rect(ctx, leftArmX, armY + torsoH - 8, armW, 5, skin);
  rect(ctx, rightArmX, armY + torsoH - 8, armW, 5, skin);
  drawTattoo(ctx, player, leftArmX, armY + 6);

  const headW = 13;
  const headY = 11;
  rect(ctx, cx - headW / 2, headY, headW, 14, skin);
  rect(ctx, cx - headW / 2 - 1, headY + 5, 1, 4, skin);
  rect(ctx, cx + headW / 2, headY + 5, 1, 4, skin);
  drawHair(ctx, player, cx, headY);
  drawBeard(ctx, player, cx, headY);

  if (player.appearance.accessory === 'lunettes') {
    rect(ctx, cx - 5, headY + 5, 10, 3, '#101010');
  } else {
    rect(ctx, cx - 4, headY + 5, 2, 2, '#1b1b1b');
    rect(ctx, cx + 2, headY + 5, 2, 2, '#1b1b1b');
  }
  rect(ctx, cx - 2, headY + 11, 4, 1, '#7a4a3a');
  if (player.age >= 45) {
    rect(ctx, cx - 5, headY + 8, 2, 1, '#00000033');
    rect(ctx, cx + 3, headY + 8, 2, 1, '#00000033');
  }

  const acc = player.appearance.accessory;
  if (acc === 'chaine') { rect(ctx, cx - 4, torsoY, 8, 1, '#f0b429'); rect(ctx, cx - 1, torsoY + 1, 2, 2, '#f0b429'); }
  if (acc === 'casquette') { rect(ctx, cx - 7, headY - 4, 14, 4, mainColor); rect(ctx, cx - 7, headY, 16, 1, mainColor); }
  if (acc === 'boucles') { rect(ctx, cx - headW / 2 - 1, headY + 9, 1, 2, '#f0b429'); rect(ctx, cx + headW / 2, headY + 9, 1, 2, '#f0b429'); }
  if (acc === 'montre') rect(ctx, rightArmX, armY + torsoH - 9, armW, 2, '#f0b429');

  if (player.injury) {
    rect(ctx, rightArmX, armY + 4, armW, 3, '#f5f5f5');
    rect(ctx, rightArmX + 1, armY + 5, armW - 2, 1, '#f85149');
  }
}

export function drawField(canvas, match, player) {
  const ctx = canvas.getContext('2d');
  const FW = 120;
  const FH = 64;
  canvas.width = FW * 3;
  canvas.height = FH * 3;
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  for (let i = 0; i < 12; i++) rect(ctx, i * 10, 0, 10, FH, i % 2 ? '#1d4d2b' : '#226237');
  rect(ctx, 0, 0, 10, FH, player.team?.colors?.[0] || '#2f81f7');
  rect(ctx, FW - 10, 0, 10, FH, match.opp.colors?.[0] || '#f85149');
  for (let y = 10; y < FW - 10; y += 10) rect(ctx, y, 0, 0.6, FH, '#ffffff88');
  for (let x = 0; x < FW; x += 4) { rect(ctx, x, FH / 2 - 8, 0.4, 2, '#ffffff55'); rect(ctx, x, FH / 2 + 6, 0.4, 2, '#ffffff55'); }
  const yard = 12 + ((match.moment * 13) % (FW - 24));
  const ballX = match.possession === 'us' ? yard : FW - yard;
  rect(ctx, ballX, 0, 1, FH, '#2f81f7aa');
  ctx.fillStyle = '#8b5a2b';
  ctx.beginPath();
  ctx.ellipse(ballX, FH / 2, 3, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`Q${Math.min(4, Math.floor(match.moment / 3) + 1)}`, FW / 2, 6);
}
