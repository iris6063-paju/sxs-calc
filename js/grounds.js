// Battlefield grounds of the arena: name, colours of the two tiles and of the surroundings (painted in bg2d.js).
export const GROUNDS = {
  colosseum: { ko: '콜로세움', tile: [0xe6dcc8, 0xd6cbb4], grass: 0x8fbf63 },
  forest: { ko: '숲 섬', tile: [0xa7d77a, 0x9bcf6f], grass: 0x86c45c },
  moon: { ko: '달밤 숲', tile: [0x5d7f6a, 0x557662], grass: 0x40604f },
  duel: { ko: '결투장 (게임풍)', tile: [0xdc9f63, 0xcb8c53], grass: 0xb98452 },
  desert: { ko: '사막 투기장', tile: [0xe4b47c, 0xd9a66e], grass: 0xd8b07a },
  snow: { ko: '설원', tile: [0xf1f6fc, 0xe3ecf6], grass: 0xf3f7fc },
  lava: { ko: '용암 지대', tile: [0x5a463f, 0x4d3c36], grass: 0x3e2e29 },
  stone: { ko: '석조 정원', tile: [0xc4c2b8, 0xb7b5ab], grass: 0x8fae74 },
};
export const GROUND_LIST = Object.entries(GROUNDS).map(([k, g]) => [k, g.ko]);
