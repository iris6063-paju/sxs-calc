// Battlefield grounds shared by the 2D arena (stage2d.js) and the 3D scene (scene.js): tile pair, ground, sky, fog and light.
/* battlefield grounds: board tiles, island top, foliage tint, sky, fog and light */
export const GROUNDS = {
  // the stone colosseum built in Blender (tools/blender_arena.py): pale stone checker tiles, the island dressing hidden
  colosseum: { ko: '콜로세움', tile: [0xe6dcc8, 0xd6cbb4], grass: 0x8fbf63, leaf: null, sky: [0x3f8fe0, 0xa9dbf3, 0xffedcc], fog: 0xd5ecf2, hemi: [0xf2f4ff, 0x8a8170, 1.15], sun: [0xfff1d6, 2.35], exp: 1.06, env: 1 },
  forest: { ko: '숲 섬', tile: [0xa7d77a, 0x9bcf6f], grass: 0x86c45c, leaf: null, sky: [0x3f8fe0, 0xa9dbf3, 0xffedcc], fog: 0xd5ecf2, hemi: [0xe6f6ff, 0x6f9050, 1.15], sun: [0xfff1d6, 2.3], exp: 1.08 },
  moon: { ko: '달밤 숲', tile: [0x5d7f6a, 0x557662], grass: 0x40604f, leaf: [0x2e5a4a, 0.55], sky: [0x0a1430, 0x2b3c6b, 0x5a4a7a], fog: 0x26345a, hemi: [0x9fb4ff, 0x1d2a2a, 0.8], sun: [0xc8d6ff, 1.25], exp: 1.05 },
  duel: { ko: '결투장 (게임풍)', tile: [0xdc9f63, 0xcb8c53], grass: 0xb98452, leaf: [0xa6a457, 0.35], sky: [0x6aa6e0, 0xf2dcb4, 0xffe8c4], fog: 0xf0dcbc, hemi: [0xfff3e0, 0x9a7048, 1.12], sun: [0xfff2d8, 2.35], exp: 1.03, sand: 1 },
  desert: { ko: '사막 투기장', tile: [0xe4b47c, 0xd9a66e], grass: 0xd8b07a, leaf: [0x9aa04a, 0.45], sky: [0x4f95d6, 0xf3d7a8, 0xffe4b8], fog: 0xf1dcb8, hemi: [0xfff1d8, 0xa07a50, 1.1], sun: [0xfff0cc, 2.6], exp: 1.05 },
  snow: { ko: '설원', tile: [0xf1f6fc, 0xe3ecf6], grass: 0xf3f7fc, leaf: [0xdfe9f2, 0.55], sky: [0x7aa6d8, 0xdbe8f5, 0xf4f8ff], fog: 0xe6eef7, hemi: [0xf4f8ff, 0x9fb2c8, 1.15], sun: [0xffffff, 1.9], exp: 0.98 },
  lava: { ko: '용암 지대', tile: [0x5a463f, 0x4d3c36], grass: 0x3e2e29, leaf: [0x3a2a24, 0.7], sky: [0x2a0e0a, 0x8a3a1c, 0xff8a3c], fog: 0x5a2a1a, hemi: [0xffb08a, 0x401a10, 0.95], sun: [0xffb070, 2.0], exp: 1.1 },
  stone: { ko: '석조 정원', tile: [0xc4c2b8, 0xb7b5ab], grass: 0x8fae74, leaf: [0x6f9a62, 0.25], sky: [0x6f9fd0, 0xc9dde8, 0xf0e6d6], fog: 0xd9e3e6, hemi: [0xeef4f8, 0x7c8a70, 1.1], sun: [0xfff4e0, 2.1], exp: 1.05 },
};
export const GROUND_LIST = Object.entries(GROUNDS).map(([k, g]) => [k, g.ko]);
