// Element names and colours, and the stand-in sticker of a unit whose picture (assets/poses, art2d.js) could not be loaded:
// a silhouette from game-icons.net (CC BY 3.0), re-coloured and outlined.
import { ICONS } from './icons.js';

export const EL = {
  phy: { ko: '물리', c: '#c9c2b2' }, wind: { ko: '바람', c: '#6fd9a8' }, water: { ko: '물', c: '#4aa8ff' },
  fire: { ko: '불', c: '#ff7a3c' }, light: { ko: '빛', c: '#ffd75a' }, dark: { ko: '어둠', c: '#b07cff' }, chaos: { ko: '혼돈', c: '#e05cb0' }, none: { ko: '보조', c: '#9fb3a5' },
};
const OUT = '#2a1b14', CREAM = '#fff6e2';
const P2 = new Map();
const path = (n) => { let p = P2.get(n); if (!p) { p = new Path2D(ICONS[n] || ICONS.ghost); P2.set(n, p); } return p; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

const MOB_ICON = [
  [/stink bomb/i, 'unlit-bomb'], [/spider queen/i, 'hanging-spider'], [/spider/i, 'spider-alt'], [/rabbit/i, 'rabbit'], [/owl/i, 'owl'], [/mantis/i, 'praying-mantis'],
  [/antlered/i, 'stag-head'], [/bear/i, 'bear-head'], [/chieftain/i, 'direwolf'], [/shaman/i, 'cultist'], [/flinger|rider/i, 'wolf-head'], [/shield|sentinel/i, 'hound'], [/wolf/i, 'direwolf'],
  [/boar/i, 'boar'], [/golem/i, 'rock-golem'], [/lobster|crab/i, 'crab'], [/eagle/i, 'eagle-emblem'], [/serpent/i, 'snake'], [/viper/i, 'cobra'], [/meerkat/i, 'squirrel'],
  [/cactus/i, 'cactus'], [/scorpion/i, 'scorpion'], [/mechosaurus/i, 'dinosaur-rex'], [/bull/i, 'bull'], [/slime/i, 'slime'], [/geocrusher/i, 'cyclops'], [/coal/i, 'stone-block'],
  [/toad|frog/i, 'frog'], [/obake/i, 'paper-lantern'], [/fishling/i, 'piranha'], [/shellsprite/i, 'spiral-shell'], [/nine-tailed/i, 'fox-head'], [/fox/i, 'fox'], [/umibozu/i, 'octopus'],
  [/dorotabo/i, 'ghost'], [/samurai/i, 'samurai-helmet'], [/beetle/i, 'scarab-beetle'], [/vinegeist/i, 'carnivorous-plant'], [/gangi/i, 'imp'], [/^nue/i, 'griffin-symbol'],
  [/tengu/i, 'harpy'], [/kamaitachi/i, 'wolverine-claws'], [/wanyudo/i, 'fire-ring'], [/kappa/i, 'turtle'], [/general|guard/i, 'visored-helm'], [/amaterasu/i, 'sun-priest'],
  [/cloudshell/i, 'snail'], [/\brat/i, 'rat'], [/hound/i, 'hound'], [/puppet/i, 'puppet'], [/sage|arbiter/i, 'warlock-hood'], [/deer/i, 'deer'], [/qinyuan/i, 'bee'], [/bifang/i, 'eagle-head'],
  [/strawman/i, 'scarecrow'], [/clayling/i, 'voodoo-doll'], [/hoarder/i, 'amphora'], [/lion|suanni/i, 'lion'], [/ginseng/i, 'sprout'], [/taowu/i, 'ogre'], [/bronze face/i, 'totem-head'],
  [/burner|cauldron/i, 'cauldron'], [/sword soul/i, 'broadsword'], [/mirror/i, 'mirror-mirror'], [/white ape/i, 'gorilla'], [/thunderling/i, 'djinn'], [/inkape/i, 'monkey'], [/xin huan/i, 'oni'],
  [/goat/i, 'goat'], [/turtle/i, 'tortoise'], [/\box/i, 'minotaur'],
];
const MOB_TINT = [
  [/fire|pyro|flame|coal|wanyudo|burner/i, 14], [/water|aqua|tide|frost|fish|kappa|umibozu|steam|spring|cloud|blue/i, 208], [/bronze/i, 32],
  [/dusty|sand|mine|clay|straw/i, 42], [/rock|golem|geocrusher|stone/i, 95], [/mech/i, 200], [/fey|fox|phantom|obake|nue|kamaitachi|tengu/i, 280],
  [/sylvan|cactus|vine|ginseng|mantis|frog|toad|deer/i, 115], [/spider|stink|nether|ink|taowu|shadow/i, 268], [/thunder|amaterasu|lion|suanni/i, 46],
];
const mobIconName = (mob) => (MOB_ICON.find(([re]) => re.test(mob.en)) || [0, 'ghost'])[1];
function mobColors(mob) {
  const m = MOB_TINT.find(([re]) => re.test(mob.en));
  const h = m ? m[1] : 18 + hash(mob.en) * 26;
  const sat = /rock|golem|geocrusher|stone|mech/i.test(mob.en) ? 14 : 62;
  return { top: `hsl(${h} ${sat}% ${mob.ty === 2 ? 72 : 66}%)`, bot: `hsl(${(h + 340) % 360} ${sat + 8}% ${mob.ty === 2 ? 44 : 38}%)`, rim: mob.ty === 2 ? '#ffd24a' : mob.ty === 1 ? '#d9c2ff' : CREAM };
}
/** static sticker of a monster, Fantomon or hero ({ en, ty }), feet at the bottom centre */
export function drawMob(ctx, w, h, mob) {
  const col = mobColors(mob), p = path(mobIconName(mob));
  const s = (Math.min(w, h) * 0.8) / 512;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2 - 256 * s, h * 0.94 - 512 * s);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 62; ctx.strokeStyle = col.rim; ctx.stroke(p);
  ctx.lineWidth = 40; ctx.strokeStyle = OUT; ctx.stroke(p);
  const g = ctx.createLinearGradient(0, 30, 0, 500); g.addColorStop(0, col.top); g.addColorStop(1, col.bot);
  ctx.fillStyle = g; ctx.fill(p);
  ctx.save(); ctx.clip(p);
  const hi = ctx.createRadialGradient(170, 120, 10, 170, 120, 330); hi.addColorStop(0, 'rgba(255,255,255,.55)'); hi.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hi; ctx.fillRect(0, 0, 512, 512);
  ctx.restore();
  ctx.restore();
  if (mob.ty === 2) { ctx.save(); ctx.translate(w / 2, h * 0.07); const cs = (w * 0.26) / 512; ctx.scale(cs, cs); ctx.translate(-256, -256); const cp = path('laurel-crown'); ctx.lineJoin = 'round'; ctx.lineWidth = 60; ctx.strokeStyle = OUT; ctx.stroke(cp); ctx.fillStyle = '#ffd24a'; ctx.fill(cp); ctx.restore(); }
}
