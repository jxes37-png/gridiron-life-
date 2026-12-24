import { SKIN_TONES, HAIR_COLORS, OUTFITS } from '../data/names.js';
import { getCity } from '../data/cities.js';
import { bmi } from '../core/physical.js';
import { positionLabel } from '../data/positions.js';
import { clamp } from '../core/rng.js';

const W = 260;
const H = 300;
const SCALE = 2;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function ellipsePath(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
}

function facePath(ctx, cx, cy, rx, ry, jaw) {
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy - 8);
  ctx.bezierCurveTo(cx - rx, cy - ry * 1.1, cx + rx, cy - ry * 1.1, cx + rx, cy - 8);
  ctx.bezierCurveTo(cx + rx, cy + ry * 0.42, cx + rx * jaw, cy + ry, cx, cy + ry);
  ctx.bezierCurveTo(cx - rx * jaw, cy + ry, cx - rx, cy + ry * 0.42, cx - rx, cy - 8);
  ctx.closePath();
}

function fillEllipse(ctx, x, y, rx, ry, color) {
  ellipsePath(ctx, x, y, rx, ry);
  ctx.fillStyle = color;
  ctx.fill();
}

function skinFill(ctx, cx, cy, r, base) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.2, cx, cy, r * 1.25);
  g.addColorStop(0, shade(base, 26));
  g.addColorStop(0.65, base);
  g.addColorStop(1, shade(base, -22));
  return g;
}

function hairColorFor(player) {
  const a = player.appearance;
  const flashy = ['bleu', 'rose', 'vert'].includes(a.hairColor);
  if (player.age >= 45 && !flashy) return '#b9b9b9';
  return HAIR_COLORS.find((c) => c.id === a.hairColor)?.color || '#1b1b1b';
}

function capPath(ctx, cx, cy, rx, ry, drop) {
  ctx.beginPath();
  ctx.moveTo(cx - rx - 2, cy - 4);
  ctx.quadraticCurveTo(cx - rx - 5, cy - ry - 12, cx, cy - ry - 10);
  ctx.quadraticCurveTo(cx + rx + 5, cy - ry - 12, cx + rx + 2, cy - 4);
  ctx.quadraticCurveTo(cx + rx * 0.55, cy - ry + drop, cx, cy - ry + drop + 3);
  ctx.quadraticCurveTo(cx - rx * 0.55, cy - ry + drop, cx - rx - 2, cy - 4);
  ctx.closePath();
}

function drawBackHair(ctx, style, cx, cy, rx, ry, color) {
  if (style === 'afro') {
    fillEllipse(ctx, cx, cy - 14, rx + 18, ry + 14, color);
  } else if (style === 'long') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - rx - 8, cy - 24);
    ctx.quadraticCurveTo(cx - rx - 16, cy + ry + 40, cx - rx - 6, cy + ry + 76);
    ctx.lineTo(cx - rx + 12, cy + ry + 76);
    ctx.quadraticCurveTo(cx - rx + 2, cy + ry, cx - rx + 4, cy - 20);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + rx + 8, cy - 24);
    ctx.quadraticCurveTo(cx + rx + 16, cy + ry + 40, cx + rx + 6, cy + ry + 76);
    ctx.lineTo(cx + rx - 12, cy + ry + 76);
    ctx.quadraticCurveTo(cx + rx - 2, cy + ry, cx + rx - 4, cy - 20);
    ctx.closePath();
    ctx.fill();
    fillEllipse(ctx, cx, cy - 18, rx + 6, ry * 0.7, color);
  }
}

function drawFrontHair(ctx, style, cx, cy, rx, ry, color) {
  if (style === 'chauve') {
    fillEllipse(ctx, cx - rx * 0.3, cy - ry + 14, rx * 0.35, 8, 'rgba(255,255,255,0.14)');
    return;
  }
  if (style === 'mohawk') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - ry + 6);
    ctx.quadraticCurveTo(cx - 13, cy - ry - 30, cx, cy - ry - 34);
    ctx.quadraticCurveTo(cx + 13, cy - ry - 30, cx + 9, cy - ry + 6);
    ctx.closePath();
    ctx.fill();
    return;
  }
  ctx.fillStyle = color;
  if (style === 'buzz') ctx.globalAlpha = 0.85;
  capPath(ctx, cx, cy, rx, ry, style === 'buzz' ? 26 : 15);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (style === 'tresses' || style === 'locks') {
    ctx.strokeStyle = color;
    ctx.lineWidth = style === 'locks' ? 6 : 4.5;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const sx = cx + side * (rx - 2 - i * 5);
        const sy = cy - ry + 10 + i * 4;
        const len = (style === 'locks' ? 76 : 56) + i * 5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx + side * (rx + 12 + i * 3), cy + 20, cx + side * (rx + 2 + i * 4), cy + len);
        ctx.stroke();
      }
    }
  }
}

function drawBeard(ctx, style, cx, cy, rx, ry, color, jaw) {
  if (style === 'aucune') return;
  if (style === 'boucle' || style === 'complete' || style === 'bouc') {
    ctx.save();
    facePath(ctx, cx, cy, rx, ry, jaw);
    ctx.clip();
    ctx.fillStyle = color;
    if (style === 'boucle') {
      ctx.globalAlpha = 0.25;
      ctx.fillRect(cx - rx, cy + 14, rx * 2, ry);
      ctx.globalAlpha = 1;
    } else if (style === 'complete') {
      ellipsePath(ctx, cx, cy + 36, rx * 0.98, ry * 0.62);
      ctx.fill();
    } else {
      ellipsePath(ctx, cx, cy + ry - 4, 17, 13);
      ctx.fill();
    }
    ctx.restore();
  }
  if (style === 'moustache' || style === 'bouc' || style === 'complete') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy + 24);
    ctx.quadraticCurveTo(cx, cy + 19, cx + 11, cy + 24);
    ctx.stroke();
  }
}

function drawEyes(ctx, player, cx, cy, rx, hair) {
  const eyeY = cy - 4;
  const dx = rx * 0.42;
  const female = player.gender === 'femme';
  if (player.appearance.accessory === 'lunettes') {
    ctx.fillStyle = 'rgba(12,16,22,0.92)';
    for (const side of [-1, 1]) {
      ellipsePath(ctx, cx + side * dx, eyeY, 14, 10);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(12,16,22,0.92)';
    ctx.lineWidth = female ? 3 : 4;
    ctx.beginPath();
    ctx.moveTo(cx - dx + 12, eyeY);
    ctx.lineTo(cx + dx - 12, eyeY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - dx - 6, eyeY - 4);
    ctx.lineTo(cx - dx + 2, eyeY - 6);
    ctx.stroke();
    return;
  }
  for (const side of [-1, 1]) {
    const x = cx + side * dx;
    fillEllipse(ctx, x, eyeY, female ? 9 : 10, female ? 7 : 6.5, '#ffffff');
    fillEllipse(ctx, x, eyeY + 0.5, 4.4, 4.4, '#5b3a1e');
    fillEllipse(ctx, x, eyeY + 0.5, 2.1, 2.1, '#14100c');
    fillEllipse(ctx, x - 1.6, eyeY - 1.6, 1.3, 1.3, 'rgba(255,255,255,0.9)');
    ctx.strokeStyle = hair;
    ctx.lineWidth = female ? 2.2 : 3.4;
    ctx.beginPath();
    ctx.moveTo(x - 10, eyeY - 13);
    ctx.quadraticCurveTo(x, eyeY - (female ? 19 : 18), x + 10, eyeY - 13);
    ctx.stroke();
    if (female) {
      ctx.strokeStyle = '#2b1b16';
      ctx.lineWidth = 1.5;
      for (const offset of [-6, 0, 6]) {
        ctx.beginPath();
        ctx.moveTo(x + offset, eyeY - 5);
        ctx.lineTo(x + offset + side * 2, eyeY - 9);
        ctx.stroke();
      }
    }
  }
}

function drawMouth(ctx, player, cx, cy) {
  const happy = (player.morale ?? 60) >= 60;
  const sad = (player.morale ?? 60) < 40;
  const female = player.gender === 'femme';
  const y = cy + 36;
  const width = female ? 12 : 13;
  ctx.strokeStyle = female ? '#a55361' : '#8a4b3a';
  ctx.lineWidth = female ? 4.2 : 3;
  ctx.beginPath();
  ctx.moveTo(cx - width, y);
  ctx.quadraticCurveTo(cx, y + (happy ? 11 : sad ? -3 : 4), cx + width, y);
  ctx.stroke();
  if (female) {
    ctx.strokeStyle = 'rgba(255,190,190,0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 7, y + 3);
    ctx.quadraticCurveTo(cx, y + 7, cx + 7, y + 3);
    ctx.stroke();
  }
  if (happy) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 8, y + 2);
    ctx.quadraticCurveTo(cx, y + 8, cx + 8, y + 2);
    ctx.stroke();
  }
}

function drawWrinkles(ctx, cx, cy, rx, ry) {
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 1.4;
  for (const dy of [16, 24]) {
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - ry + dy);
    ctx.quadraticCurveTo(cx, cy - ry + dy - 3, cx + 18, cy - ry + dy);
    ctx.stroke();
  }
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * (rx * 0.42 + 12), cy - 6);
    ctx.lineTo(cx + side * (rx * 0.42 + 18), cy - 9);
    ctx.moveTo(cx + side * (rx * 0.42 + 12), cy - 1);
    ctx.lineTo(cx + side * (rx * 0.42 + 18), cy + 1);
    ctx.stroke();
  }
}

function drawTorso(ctx, player, cx, shoulder, main, second, jersey, outfitId) {
  const armY = 214;
  ctx.fillStyle = skinFill(ctx, cx, 250, 90, SKIN_TONES.find((s) => s.id === player.skinTone)?.color || '#d9a066');
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * (shoulder - 4), armY);
    ctx.quadraticCurveTo(cx + side * (shoulder + 16), armY + 6, cx + side * (shoulder + 14), H);
    ctx.lineTo(cx + side * (shoulder - 8), H);
    ctx.closePath();
    ctx.fill();
  }
  const g = ctx.createLinearGradient(0, 196, 0, H);
  g.addColorStop(0, shade(main, 22));
  g.addColorStop(1, shade(main, -18));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - shoulder, H);
  ctx.lineTo(cx - shoulder, 238);
  ctx.quadraticCurveTo(cx - shoulder, 206, cx - 30, 196);
  ctx.quadraticCurveTo(cx, 216, cx + 30, 196);
  ctx.quadraticCurveTo(cx + shoulder, 206, cx + shoulder, 238);
  ctx.lineTo(cx + shoulder, H);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = main;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * (shoulder - 6), armY - 2);
    ctx.quadraticCurveTo(cx + side * (shoulder + 16), armY + 4, cx + side * (shoulder + 15), armY + 22);
    ctx.lineTo(cx + side * (shoulder - 6), armY + 18);
    ctx.closePath();
    ctx.fill();
  }

  if (jersey) {
    ctx.strokeStyle = second;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 30, 196);
    ctx.quadraticCurveTo(cx, 216, cx + 30, 196);
    ctx.stroke();
    ctx.fillStyle = second;
    for (const side of [-1, 1]) ctx.fillRect(cx + side * (shoulder + 2) - 8, armY + 12, 16, 4);
    const number = (player.firstName.length * 7 + player.lastName.length * 13) % 99 + 1;
    ctx.textAlign = 'center';
    ctx.font = '700 30px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillText(String(number), cx + 1, 263);
    ctx.fillStyle = second;
    ctx.fillText(String(number), cx, 261);
    ctx.font = '600 11px sans-serif';
    ctx.fillText(positionLabel(player), cx, 282);
  } else if (outfitId === 'luxe') {
    ctx.fillStyle = '#f5f5f5';
    ctx.beginPath();
    ctx.moveTo(cx - 15, 197);
    ctx.lineTo(cx, 232);
    ctx.lineTo(cx + 15, 197);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7a1f2b';
    ctx.beginPath();
    ctx.moveTo(cx - 4, 206);
    ctx.lineTo(cx + 4, 206);
    ctx.lineTo(cx + 6, 240);
    ctx.lineTo(cx, 248);
    ctx.lineTo(cx - 6, 240);
    ctx.closePath();
    ctx.fill();
  } else if (outfitId === 'streetwear') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2.5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 10, 206);
      ctx.lineTo(cx + side * 12, 236);
      ctx.stroke();
    }
  } else if (outfitId === 'sport') {
    ctx.strokeStyle = second;
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * (shoulder - 8), 220);
      ctx.lineTo(cx + side * (shoulder - 8), H);
      ctx.stroke();
    }
  } else if (outfitId === 'flashy') {
    ctx.fillStyle = second;
    for (const [dx, dy] of [[-30, 240], [24, 258], [-12, 278]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, dy - 5);
      ctx.lineTo(cx + dx + 2, dy);
      ctx.lineTo(cx + dx + 5, dy + 2);
      ctx.lineTo(cx + dx - 5, dy + 2);
      ctx.lineTo(cx + dx - 2, dy);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawTattooMotif(ctx, motif, ink, cityName) {
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 2;
  switch (motif) {
    case 'etoile': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 8 : 3.4;
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const x = Math.cos(ang) * r;
        const y = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'couronne':
      ctx.beginPath();
      ctx.moveTo(-8, 5);
      ctx.lineTo(-8, -5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(0, -7);
      ctx.lineTo(4, 0);
      ctx.lineTo(8, -5);
      ctx.lineTo(8, 5);
      ctx.closePath();
      ctx.fill();
      break;
    case 'serpent':
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-7, 6);
      ctx.bezierCurveTo(7, 4, -7, -2, 5, -6);
      ctx.stroke();
      fillEllipse(ctx, 6, -7, 2.6, 2.6, ink);
      break;
    case 'loup':
      ctx.beginPath();
      ctx.moveTo(-7, -6);
      ctx.lineTo(-3, -2);
      ctx.lineTo(3, -2);
      ctx.lineTo(7, -6);
      ctx.lineTo(6, 4);
      ctx.lineTo(0, 8);
      ctx.lineTo(-6, 4);
      ctx.closePath();
      ctx.fill();
      break;
    case 'couronne-epines':
      ellipsePath(ctx, 0, 0, 7, 7);
      ctx.stroke();
      for (let i = 0; i  < 8; i++) {
        const ang = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 7, Math.sin(ang) * 7);
        ctx.lineTo(Math.cos(ang) * 10, Math.sin(ang) * 10);
        ctx.stroke();
      }
      break;
    case 'nom-ville':
      ctx.font = '700 7px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cityName.slice(0, 14), 0, 0);
      ctx.fillRect(-14, 3, 28, 1.4);
      break;
    case 'croix':
      ctx.fillRect(-1.6, -8, 3.2, 16);
      ctx.fillRect(-6, -3, 12, 3.2);
      break;
    case 'jauge':
      ctx.lineWidth = 2.2;
      for (const dx of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(dx, -8);
        ctx.quadraticCurveTo(dx + 3, 0, dx, 8);
        ctx.stroke();
      }
      break;
    default:
      fillEllipse(ctx, 0, 0, 4, 4, ink);
  }
}

function drawTattoos(ctx, player, cx, cy, rx, ry, shoulder) {
  const t = player.appearance.tattoo;
  if (!t) return;
  const zones = {
    'bras-droit': [cx + shoulder + 6, 262, 1],
    'bras-gauche': [cx - shoulder - 6, 262, -1],
    epaule: [cx + shoulder - 2, 226, 0.9],
    torse: [cx + 17, 208, 0.85],
    cou: [cx + 13, cy + ry + 12, 0.8],
  };
  const [x, y, s] = zones[t.zone] || zones['bras-droit'];
  const cityName = getCity(player.birthCityId).city;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  drawTattooMotif(ctx, t.motif, 'rgba(24,28,36,0.85)', cityName);
  ctx.restore();
}

function drawAccessories(ctx, player, cx, cy, rx, ry, shoulder, main) {
  const acc = player.appearance.accessory;
  if (acc === 'chaine') {
    ctx.strokeStyle = '#f0b429';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 24, 204);
    ctx.quadraticCurveTo(cx, 242, cx + 24, 204);
    ctx.stroke();
    fillEllipse(ctx, cx, 234, 5.5, 5.5, '#f0b429');
    fillEllipse(ctx, cx - 1.5, 232, 1.6, 1.6, '#fff3c4');
  } else if (acc === 'casquette') {
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(cx - rx - 4, cy - ry + 12);
    ctx.quadraticCurveTo(cx, cy - ry - 26, cx + rx + 4, cy - ry + 12);
    ctx.closePath();
    ctx.fill();
    fillEllipse(ctx, cx + 16, cy - ry + 13, rx * 0.85, 7, shade(main, -28));
  } else if (acc === 'boucles') {
    for (const side of [-1, 1]) fillEllipse(ctx, cx + side * rx, cy + 22, 3, 3, '#f0b429');
  } else if (acc === 'montre') {
    ctx.fillStyle = '#f0b429';
    ctx.fillRect(cx + shoulder + 1, 286, 11, 5);
  }
}

export function drawAvatar(canvas, player, opts = {}) {
  const ctx = canvas.getContext('2d');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const p = player;
  const female = p.gender === 'femme';
  const jaw = female ? 0.58 : p.gender === 'homme' ? 0.86 : 0.78;
  const skin = SKIN_TONES.find((s) => s.id === p.skinTone)?.color || '#d9a066';
  const build = clamp((bmi(p) - 17) / 15, 0, 1.4);
  const cx = W / 2;
  const cy = 104;
  const rx = 50 + build * 9;
  const ry = 60 + build * 5;
  const shoulder = 62 + build * 20 + (female ? -5 : p.gender === 'homme' ? 4 : 0);
  const hair = hairColorFor(p);
  const jersey = opts.jersey && p.team;
  const outfit = OUTFITS.find((o) => o.id === p.appearance.outfit);
  const main = jersey ? p.team.colors[0] : (outfit?.color || '#3a3f4b');
  const second = jersey ? p.team.colors[1] : '#e6edf3';

  const halo = ctx.createRadialGradient(cx, 140, 30, cx, 140, 160);
  halo.addColorStop(0, 'rgba(64,84,116,0.55)');
  halo.addColorStop(1, 'rgba(13,17,23,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  drawBackHair(ctx, p.appearance.hairStyle, cx, cy, rx, ry, hair);
  drawTorso(ctx, p, cx, shoulder, main, second, jersey, p.appearance.outfit);

  const neck = female ? 25 : 30;
  ctx.fillStyle = skin;
  ctx.fillRect(cx - neck / 2, cy + ry - 16, neck, 62);
  fillEllipse(ctx, cx, 202, neck / 2, 17, skin);
  fillEllipse(ctx, cx, cy + ry - 8, 21, 8, 'rgba(0,0,0,0.16)');

  for (const side of [-1, 1]) {
    fillEllipse(ctx, cx + side * (rx - 1), cy + 10, 8, 12, skin);
    fillEllipse(ctx, cx + side * (rx - 1), cy + 10, 4, 7, shade(skin, -18));
  }

  facePath(ctx, cx, cy, rx, ry, jaw);
  ctx.fillStyle = skinFill(ctx, cx, cy, rx + ry, skin);
  ctx.fill();
  if (build > 0.45) {
    fillEllipse(ctx, cx - rx * 0.55, cy + 22, 13, 9, shade(skin, 10));
    fillEllipse(ctx, cx + rx * 0.55, cy + 22, 13, 9, shade(skin, 10));
  }

  drawBeard(ctx, p.appearance.beard, cx, cy, rx, ry, hair, jaw);
  drawEyes(ctx, p, cx, cy, rx, hair);

  ctx.strokeStyle = shade(skin, -38);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 1, cy + 4);
  ctx.quadraticCurveTo(cx + 5, cy + 15, cx - 3, cy + 17);
  ctx.stroke();

  drawMouth(ctx, p, cx, cy);
  if (p.age >= 45) drawWrinkles(ctx, cx, cy, rx, ry);
  drawFrontHair(ctx, p.appearance.hairStyle, cx, cy, rx, ry, hair);
  drawAccessories(ctx, p, cx, cy, rx, ry, shoulder, main);
  drawTattoos(ctx, p, cx, cy, rx, ry, shoulder);

  if (p.injury) {
    ctx.save();
    ctx.translate(cx - shoulder - 6, 248);
    ctx.rotate(-0.18);
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(-10, -6, 20, 12);
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(-10, -1.5, 20, 3);
    ctx.fillStyle = '#f85149';
    ctx.fillRect(-1.5, -4, 3, 8);
    ctx.fillRect(-4, -1.5, 8, 3);
    ctx.restore();
  }
}

export function drawField(canvas, match, player) {
  const ctx = canvas.getContext('2d');
  const FW = 120;
  const FH = 64;
  canvas.width = FW * 3;
  canvas.height = FH * 3;
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, FH);
  g.addColorStop(0, '#2a7a44');
  g.addColorStop(1, '#1d5c33');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FW, FH);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(i * 10, 0, 10, FH);
  }
  ctx.fillStyle = player.team?.colors?.[0] || '#2f81f7';
  ctx.fillRect(0, 0, 10, FH);
  ctx.fillStyle = match.opp.colors?.[0] || '#f85149';
  ctx.fillRect(FW - 10, 0, 10, FH);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let y = 10; y < FW - 10; y += 10) ctx.fillRect(y, 0, 0.5, FH);
  const yard = 12 + ((match.moment * 13) % (FW - 24));
  const ballX = match.possession === 'us' ? yard : FW - yard;
  ctx.fillStyle = 'rgba(47,129,247,0.65)';
  ctx.fillRect(ballX, 0, 1, FH);
  ctx.fillStyle = '#8b5a2b';
  ctx.beginPath();
  ctx.ellipse(ballX, FH / 2, 3, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '6px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Q${Math.min(4, Math.floor(match.moment / 3) + 1)}`, FW / 2, 7);
}
