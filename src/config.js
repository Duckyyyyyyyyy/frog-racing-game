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
  drift1Boost: [0.15, 0.8],
  drift2Boost: [0.25, 1.2],
  // Xuất phát
  startBoost: [0.3, 1.0],
  startSlip: 0.5,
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
  { id: 'xanhdong', name: 'Ếch Xanh Đồng', role: 'Cân bằng, dễ chơi', s: [6, 6, 6, 5, 5, 5], skin: '#4f9a3a', spot: '#2c5620', belly: '#ece4ad', eye: '#c9a43a' },
  { id: 'caymatdo', name: 'Ếch Cây Mắt Đỏ', role: 'Nhảy cao, hợp đường tắt', s: [5, 6, 6, 9, 4, 3], skin: '#62c043', spot: '#3d8f2c', belly: '#f2e2a4', eye: '#d8231f', slim: true },
  { id: 'coctia', name: 'Cóc Tía', role: 'Nặng, húc người', s: [7, 4, 4, 4, 5, 9], skin: '#7a4e9c', spot: '#4a2b66', belly: '#cdb3dd', eye: '#e0a030', warty: true, bulky: 1.12 },
  { id: 'phitieu', name: 'Ếch Phi Tiêu Lam', role: 'Nhẹ, linh hoạt', s: [6, 8, 7, 4, 6, 2], skin: '#2f7fd2', spot: '#0b1a36', belly: '#2b6fbd', eye: '#111111', dots: true, slim: true },
  { id: 'enhuong', name: 'Ễnh Ương Bụng Bự', role: 'Lưỡi dài, chuyên kéo người', s: [5, 4, 5, 4, 9, 6], skin: '#8b8a3e', spot: '#5a5822', belly: '#f0e7b2', eye: '#c08a2a', bulky: 1.15 },
  { id: 'thuytinh', name: 'Ếch Thủy Tinh', role: 'Bứt tốc nhanh sau khi ngã', s: [5, 9, 7, 6, 4, 2], skin: '#9fe39a', spot: '#d6ffd0', belly: '#d9f2d2', eye: '#e8d070', glass: true, slim: true },
  { id: 'sungla', name: 'Ếch Sừng Lá Khô', role: 'Trâu bò, khó bị xô', s: [6, 4, 4, 5, 6, 8], skin: '#a8743c', spot: '#69421d', belly: '#dcc394', eye: '#c06a20', horns: true, bulky: 1.05 },
  { id: 'baycanh', name: 'Ếch Bay Cánh Màng', role: 'Rơi chậm hơn 15%, bay xa', s: [6, 5, 6, 8, 5, 3], skin: '#3da36f', spot: '#1e5a3a', belly: '#f2f0c2', eye: '#d0a030', webbed: true, glide: 0.85 },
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
  { name: 'Bạn', shirt: '#e8692f', helmet: '#f5c451', dot: '#F5C451', skin: '#e9b98f' },
  { name: 'TômKhô', shirt: '#b5643a', helmet: '#f2efe6', dot: '#B5643A', skin: '#d9a07a', hat: 'nonla' },
  { name: 'BaLúa', shirt: '#2e5a88', helmet: '#c2452d', dot: '#2E5A88', skin: '#c98d68' },
  { name: 'MèoSen', shirt: '#3f8f4a', helmet: '#f7d9e4', dot: '#3F8F4A', skin: '#f0c9a6' },
  { name: 'GióNồm', shirt: '#9b6bc9', helmet: '#2a2a2a', dot: '#9B6BC9', skin: '#e3b08a' },
  { name: 'CáLóc', shirt: '#e2683c', helmet: '#3a6b6f', dot: '#E2683C', skin: '#b97f5c', hat: 'nonla' },
  { name: 'MâyChiều', shirt: '#5bb3d6', helmet: '#ffffff', dot: '#5BB3D6', skin: '#f2cfae' },
  { name: 'ĐậuĐỏ', shirt: '#c2452d', helmet: '#f5c451', dot: '#C2452D', skin: '#d39a74' },
];

export const DIFFICULTY = {
  de: { label: 'Dễ', speed: 0.88, shortcut: 0, tongueChance: 0.25, delay: 0.6, dodge: 0.1, skill: 0.15, bite: 0.03 },
  thuong: { label: 'Thường', speed: 0.95, shortcut: 0.3, tongueChance: 0.55, delay: 0.4, dodge: 0.35, skill: 0.5, bite: 0.1 },
  kho: { label: 'Khó', speed: 1.0, shortcut: 0.7, tongueChance: 0.85, delay: 0.25, dodge: 0.65, skill: 0.85, bite: 0.25 },
};
