// Số liệu gameplay lấy từ tài liệu thiết kế (GDD). Mọi con số là giá trị khởi điểm để chỉnh khi chơi thử.
export const CFG = {
  dt: 1 / 60,
  laps: 3,
  finishGrace: 30,
  // Di chuyển (ếch cân bằng: Ếch Xanh Đồng)
  maxSpeed: 28,
  accelTime: 3.5,
  turnLow: 110, // độ/giây ở tốc độ thấp
  turnHigh: 65, // độ/giây ở tốc độ tối đa
  airSteer: 0.3,
  grassMult: 0.68,
  mudMult: 0.55,
  padMult: 0.95,
  barLoss: 0.3,
  // Nhảy
  gravity: 30,
  jumpTap: 9,
  jumpFull: 14,
  jumpFwd: 4,
  chargeTime: 0.5,
  chargeSlow: 0.9,
  jumpBuffer: 0.12,
  coyote: 0.1,
  perfectWindow: 0.15,
  perfectBoost: 0.12,
  perfectDur: 0.6,
  padBounce: 0.8,
  padJumpMult: 1.3, // lá sen: nảy thêm 30% độ cao
  // Trượt bụng
  drift1: 0.8,
  drift2: 1.6,
  drift1Boost: [0.2, 0.9],
  drift2Boost: [0.35, 1.5],
  // Xuất phát
  startBoost: [0.3, 1.0],
  startSlip: 0.35,
  // Lưỡi
  tongue: {
    range: 18,
    coneHalf: 15, // nón 30°
    windup: 0.2,
    speed: 60,
    maxFlight: 0.3,
    retract: 0.25,
    cdHit: 8,
    cdMiss: 4,
    shooterBoost: [0.15, 1.0],
    immune: 2,
    knockGround: 1.5,
    knockAir: 0.8,
    repeatWindow: 6,
    biteWindow: 0.25,
    biteStun: 0.8,
    dodgeHeight: 1.2,
  },
  respawnTime: 2,
  // Côn trùng
  fly: { jumpPerStack: 0.25, maxStacks: 3, dur: 6 },
  mosquito: { dur: 6, dodgeDist: 4 },
  eatRadiusAir: 2,
  eatRadiusGround: 1,
  insectRespawn: [10, 15],
  // Vật phẩm
  itemRespawn: 2,
  roulette: 1.5,
  catchupGap: 8, // giây sau người dẫn đầu thì được +5% tốc độ
};

// 6 vật phẩm có trong bản chơi thử này (GDD có 12)
export const ITEMS = {
  mushroom: { name: 'Nấm Phồng', boost: 0.4, dur: 1.5 },
  triple: { name: 'Ba Nấm Phồng' },
  seed: { name: 'Hạt Sen Bắn Thẳng', range: 60, speed: 55, knock: 1.2 },
  bubble: { name: 'Bong Bóng Nhớt', spin: 1.0 },
  shield: { name: 'Lá Sen Khiên', dur: 8 },
  magic: { name: 'Lưỡi Thần', range: 30 },
};

// Tỉ lệ theo hạng (cột Hạng 1–2, 3–4, 5–6, 7–8) lấy từ GDD cho 6 món đã làm; mỗi cột được chia lại cho đủ 100%.
export const ITEM_ODDS = {
  mushroom: [15, 20, 15, 10],
  triple: [0, 8, 15, 20],
  seed: [15, 15, 10, 5],
  bubble: [25, 10, 5, 0],
  shield: [20, 10, 5, 0],
  magic: [0, 8, 10, 10],
};

// 8 loài ếch: tổng chỉ số 33 (tốc độ, tăng tốc, lái, nhảy, lưỡi, cân nặng)
export const FROGS = [
  { id: 'xanhdong', name: 'Ếch Ngựa Vằn', role: 'Cân bằng, dễ chơi', s: [6, 6, 6, 5, 5, 5], animal: 'zebra', skin: '#f6f3ec', spot: '#26262c', belly: '#fffaf0', eye: '#6a4a2a', acc: '#26262c' },
  { id: 'caymatdo', name: 'Ếch Sừng Hươu', role: 'Nhảy cao, hợp đường tắt', s: [5, 6, 6, 9, 4, 3], animal: 'deer', skin: '#c98a4e', spot: '#fff4e0', belly: '#f6e6c8', eye: '#5a3418', acc: '#f0dcb4', slim: true },
  { id: 'coctia', name: 'Ếch Sư Tử', role: 'Nặng, húc người', s: [7, 4, 4, 4, 5, 9], animal: 'lion', skin: '#eab24c', spot: '#c9862e', belly: '#f8e4b4', eye: '#d08a20', acc: '#c4592a', bulky: 1.12 },
  { id: 'phitieu', name: 'Ếch Hổ Vằn', role: 'Nhẹ, linh hoạt', s: [6, 8, 7, 4, 6, 2], animal: 'tiger', skin: '#f2892c', spot: '#2a1a14', belly: '#fff3e2', eye: '#6aa83a', acc: '#2a1a14', slim: true },
  { id: 'enhuong', name: 'Ếch Hươu Cao Cổ', role: 'Lưỡi dài, chuyên kéo người', s: [5, 4, 5, 4, 9, 6], animal: 'giraffe', skin: '#f3c65e', spot: '#b9692c', belly: '#fff1cc', eye: '#7a4a20', acc: '#8a4a22', bulky: 1.15 },
  { id: 'thuytinh', name: 'Ếch Tai Thỏ', role: 'Bứt tốc nhanh sau khi ngã', s: [5, 9, 7, 6, 4, 2], animal: 'rabbit', skin: '#f5eee8', spot: '#ffc4d2', belly: '#ffffff', eye: '#d0507a', acc: '#ffb3c6', slim: true },
  { id: 'sungla', name: 'Ếch Trâu Rừng', role: 'Trâu bò, khó bị xô', s: [6, 4, 4, 5, 6, 8], animal: 'buffalo', skin: '#77707c', spot: '#5a5460', belly: '#c4bac0', eye: '#c06a20', acc: '#f1e6cc', bulky: 1.05 },
  { id: 'baycanh', name: 'Ếch Cánh Chim', role: 'Rơi chậm hơn 15%, bay xa', s: [6, 5, 6, 8, 5, 3], animal: 'bird', skin: '#4aa6e2', spot: '#86c8f0', belly: '#f8f6e8', eye: '#2a2a2a', acc: '#ffffff', webbed: true, glide: 0.85 },
];

export function frogStats(f) {
  const [spd, acc, turn, jump, tongue, weight] = f.s;
  const k = (v) => (v - 1) / 9;
  return {
    maxSpeed: 25 + k(spd) * 5,
    accelTime: 4.5 - k(acc) * 1.7,
    turnMult: 0.8 + k(turn) * 0.4,
    jumpMult: 0.85 + k(jump) * 0.35, // nhân độ cao
    tongueRange: 15 + k(tongue) * 7,
    tongueCd: 10 - k(tongue) * 4,
    weight: 0.6 + k(weight) * 0.9,
    knockMod: -0.2 * k(weight),
    gravityMult: f.glide || 1,
  };
}

// Người cưỡi AI (tên lấy theo UI prototype) và người chơi
export const RIDERS = [
  { name: 'Bạn', shirt: '#e8692f', helmet: '#f5c451', dot: '#F5C451', skin: '#e9b98f', hair: '#3a2a22' },
  { name: 'Tôm Khô', shirt: '#b5643a', helmet: '#f2efe6', dot: '#B5643A', skin: '#d9a07a', hat: 'nonla', hair: '#5a3a26' },
  { name: 'Ba Lúa', shirt: '#2e5a88', helmet: '#c2452d', dot: '#2E5A88', skin: '#c98d68', hair: '#2a1e1a' },
  { name: 'Mèo Sen', shirt: '#3f8f4a', helmet: '#f7d9e4', dot: '#3F8F4A', skin: '#f0c9a6', hair: '#8a4a2a' },
  { name: 'Gió Nồm', shirt: '#9b6bc9', helmet: '#2a2a2a', dot: '#9B6BC9', skin: '#e3b08a', hair: '#1e1a22' },
  { name: 'Cá Lóc', shirt: '#e2683c', helmet: '#3a6b6f', dot: '#E2683C', skin: '#b97f5c', hat: 'nonla', hair: '#6a3a28' },
  { name: 'Mây Chiều', shirt: '#5bb3d6', helmet: '#ffffff', dot: '#5BB3D6', skin: '#f2cfae', hair: '#3a2a40' },
  { name: 'Đậu Đỏ', shirt: '#c2452d', helmet: '#f5c451', dot: '#C2452D', skin: '#d39a74', hair: '#9a5a30' },
];

export const DIFFICULTY = {
  de: { label: 'Dễ', speed: 0.93, shortcut: 0, tongueChance: 0.25, delay: 0.6, dodge: 0.1, skill: 0.15, bite: 0.03 },
  thuong: { label: 'Thường', speed: 0.98, shortcut: 0.3, tongueChance: 0.55, delay: 0.4, dodge: 0.35, skill: 0.5, bite: 0.1 },
  kho: { label: 'Khó', speed: 1.03, shortcut: 0.7, tongueChance: 0.85, delay: 0.25, dodge: 0.65, skill: 0.85, bite: 0.25 },
};
