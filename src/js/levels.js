// Level and chapter data for Shadows of the Manor.
// Each entry is one playable level. Keep this file data-only.
export const CHAPTERS = [
  { id: 0, title: 'فصل ۱: عمارت قدیمی', tint: [1.0, 0.95, 0.88], fog: 0x0a0c12, bg: 0x05060a, story: 'عمارت پدربزرگ. درها قفل‌اند و سایه در تاریکی پرسه می‌زند.' },
  { id: 1, title: 'فصل ۲: زیرزمین', tint: [0.85, 0.95, 1.05], fog: 0x080a14, bg: 0x04050a, story: 'پله‌ها به زیرزمین می‌رسند. هوا سردتر است و صداها نزدیک‌تر.' },
  { id: 2, title: 'فصل ۳: باغ زمستانی', tint: [0.9, 1.05, 1.0], fog: 0x0a1014, bg: 0x04080a, story: 'پنجره‌ها به باغی برفی باز می‌شوند. سایه هم آنجا صبر می‌کند.' },
  { id: 3, title: 'فصل ۴: کتابخانهٔ پنهان', tint: [1.1, 0.95, 0.8], fog: 0x0c0a08, bg: 0x060504, story: 'قفسه‌ها پر از کتاب‌هایی‌اند که نباید خوانده شوند.' },
  { id: 4, title: 'فصل ۵: برج ساعت', tint: [0.95, 0.85, 1.1], fog: 0x0a0814, bg: 0x05040a, story: 'بالای برج، ساعت ایستاده است. فقط یک راه برای فرار مانده.' },
];

const TYPES = ['find', 'power', 'chase', 'timer', 'candles', 'collect'];

const DEFAULT_SPAWN = { x: 24.3, z: 27.6, yaw: Math.PI };
const DEFAULT_CANDLES = [
  { x: 16.5, z: 14.2 }, { x: 31.5, z: 14.2 }, { x: 12.0, z: 20.0 },
  { x: 36.0, z: 20.0 }, { x: 24.0, z: 10.5 }, { x: 24.0, z: 28.5 },
];
const DEFAULT_PICKUPS = null;
const DEFAULT_LOCKED = ['libraryDoor', 'bedroomDoor', 'frontDoor'];

const EXPLICIT = [
  { id: 0, chapter: 0, level: 0, type: 'find', target: 1, timeLimit: 0, monsterStart: false,
    title: 'فصل ۱ — مرحله ۱: کلید کتابخانه', story: 'کلید کتابخانه را در اتاق غذاخوری پیدا کن.',
    spawn: { x: 24.3, z: 27.6, yaw: Math.PI }, exitDoor: 'frontDoor',
    lockedDoors: ['libraryDoor', 'bedroomDoor', 'frontDoor'], activePickups: ['libraryKey', 'batteryLiving', 'batteryKitchen'],
    candles: DEFAULT_CANDLES.slice(0, 4), monsterPos: { x: 4.5, z: 19.5 } },
  { id: 1, chapter: 0, level: 1, type: 'power', target: 1, timeLimit: 0, monsterStart: false,
    title: 'فصل ۱ — مرحله ۲: برق', story: 'فیوز را در آشپزخانه بردار و در جعبهٔ برق نصب کن.',
    spawn: { x: 33.0, z: 12.0, yaw: Math.PI }, exitDoor: 'frontDoor',
    lockedDoors: ['bedroomDoor', 'frontDoor'], activePickups: ['fuse', 'batteryKitchen', 'batteryBath'],
    candles: DEFAULT_CANDLES.slice(0, 4), monsterPos: { x: 4.5, z: 19.5 } },
  { id: 2, chapter: 0, level: 2, type: 'collect', target: 2, timeLimit: 0, monsterStart: false,
    title: 'فصل ۱ — مرحله ۳: جمع‌آوری', story: 'دو باتری پنهان در اتاق‌ها را پیدا کن.',
    spawn: { x: 9.0, z: 24.0, yaw: 0 }, exitDoor: 'frontDoor',
    lockedDoors: ['frontDoor'], activePickups: null,
    candles: DEFAULT_CANDLES.slice(0, 3), monsterPos: { x: 4.5, z: 19.5 } },
  { id: 3, chapter: 0, level: 3, type: 'candles', target: 3, timeLimit: 0, monsterStart: false,
    title: 'فصل ۱ — مرحله ۴: شمع‌ها', story: 'سه شمع را در عمارت روشن کن.',
    spawn: { x: 24.3, z: 27.6, yaw: Math.PI }, exitDoor: 'frontDoor',
    lockedDoors: ['frontDoor'], activePickups: ['batteryLiving'],
    candles: DEFAULT_CANDLES.slice(0, 5), monsterPos: { x: 4.5, z: 19.5 } },
  { id: 4, chapter: 0, level: 4, type: 'chase', target: 1, timeLimit: 0, monsterStart: true,
    title: 'فصل ۱ — مرحله ۵: تعقیب', story: 'سایه بیدار شد. فرار کن.',
    spawn: { x: 21.0, z: 9.0, yaw: Math.PI }, exitDoor: 'frontDoor',
    lockedDoors: ['frontDoor'], activePickups: ['masterKey'],
    candles: DEFAULT_CANDLES.slice(0, 2), monsterPos: { x: 16.5, z: 14.2 } },
  { id: 5, chapter: 0, level: 5, type: 'timer', target: 1, timeLimit: 90, monsterStart: false,
    title: 'فصل ۱ — مرحله ۶: فرار', story: 'قبل از پایان وقت به درِ اصلی برس.',
    spawn: { x: 39.0, z: 24.0, yaw: Math.PI }, exitDoor: 'frontDoor',
    lockedDoors: [], activePickups: ['batteryLiving', 'batteryKitchen'],
    candles: DEFAULT_CANDLES.slice(0, 2), monsterPos: { x: 4.5, z: 19.5 } },
  { id: 6, chapter: 1, level: 0, type: 'find', target: 2, timeLimit: 0, monsterStart: false,
    title: 'فصل ۲ — مرحله ۱: دو کلید', story: 'کلید کتابخانه و کلید اتاق خواب را پیدا کن.',
    spawn: { x: 6.0, z: 9.0, yaw: 0 }, exitDoor: 'frontDoor',
    lockedDoors: ['bedroomDoor', 'libraryDoor', 'frontDoor'], activePickups: null,
    candles: DEFAULT_CANDLES, monsterPos: { x: 4.5, z: 19.5 } },
  { id: 7, chapter: 1, level: 1, type: 'power', target: 1, timeLimit: 0, monsterStart: true,
    title: 'فصل ۲ — مرحله ۲: برق در تاریکی', story: 'در تاریکی فیوز را نصب کن، سایه بیدار است.',
    spawn: { x: 43.0, z: 9.0, yaw: Math.PI }, exitDoor: 'frontDoor',
    lockedDoors: ['frontDoor'], activePickups: ['fuse', 'batteryNursery', 'batteryBath'],
    candles: DEFAULT_CANDLES.slice(0, 3), monsterPos: { x: 36.0, z: 20.0 } },
  { id: 8, chapter: 1, level: 2, type: 'collect', target: 3, timeLimit: 0, monsterStart: false,
    title: 'فصل ۲ — مرحله ۳: سه باتری', story: 'سه باتری پنهان را جمع کن.',
    spawn: { x: 9.0, z: 24.0, yaw: 0 }, exitDoor: 'frontDoor',
    lockedDoors: ['frontDoor'], activePickups: null,
    candles: DEFAULT_CANDLES.slice(0, 4), monsterPos: { x: 4.5, z: 19.5 } },
  { id: 9, chapter: 1, level: 3, type: 'candles', target: 4, timeLimit: 0, monsterStart: false,
    title: 'فصل ۲ — مرحله ۴: چهار شمع', story: 'چهار شمع را در عمارت روشن کن.',
    spawn: { x: 24.3, z: 27.6, yaw: Math.PI }, exitDoor: 'frontDoor',
    lockedDoors: ['frontDoor'], activePickups: ['batteryLiving'],
    candles: DEFAULT_CANDLES, monsterPos: { x: 4.5, z: 19.5 } },
  { id: 10, chapter: 1, level: 4, type: 'chase', target: 1, timeLimit: 0, monsterStart: true,
    title: 'فصل ۲ — مرحله ۵: تعقیب سریع', story: 'سایه سریع‌تر است. فرار کن.',
    spawn: { x: 39.0, z: 24.0, yaw: Math.PI }, exitDoor: 'frontDoor',
    lockedDoors: ['frontDoor'], activePickups: ['masterKey'],
    candles: DEFAULT_CANDLES.slice(0, 2), monsterPos: { x: 31.5, z: 14.2 } },
  { id: 11, chapter: 1, level: 5, type: 'timer', target: 1, timeLimit: 75, monsterStart: false,
    title: 'فصل ۲ — مرحله ۶: فرار سریع', story: '۷۵ ثانیه وقت داری.',
    spawn: { x: 6.0, z: 9.0, yaw: 0 }, exitDoor: 'frontDoor',
    lockedDoors: [], activePickups: ['batteryLiving', 'batteryKitchen', 'batteryBath'],
    candles: DEFAULT_CANDLES.slice(0, 2), monsterPos: { x: 4.5, z: 19.5 } },
];

export const LEVELS = [...EXPLICIT];

for (let c = 2; c < CHAPTERS.length; c++) {
  for (let l = 0; l < 6; l++) {
    const type = TYPES[(c + l) % TYPES.length];
    const target = type === 'find' ? (l % 3) + 1 : type === 'collect' ? 2 + (l % 3) : type === 'candles' ? 3 + (l % 3) : 1;
    const timeLimit = type === 'timer' ? 90 + c * 10 - l * 4 : 0;
    LEVELS.push({
      id: c * 6 + l,
      chapter: c,
      level: l,
      title: `${CHAPTERS[c].title.split(':')[1].trim()} — مرحله ${l + 1}`,
      story: CHAPTERS[c].story,
      type,
      target,
      timeLimit,
      monsterStart: type === 'chase' || type === 'timer',
      spawn: DEFAULT_SPAWN,
      exitDoor: 'frontDoor',
      lockedDoors: DEFAULT_LOCKED,
      activePickups: DEFAULT_PICKUPS,
      candles: DEFAULT_CANDLES.slice(0, Math.max(4, target + 1)),
      monsterPos: { x: 4.5, z: 19.5 },
    });
  }
}

for (const lv of LEVELS) {
  if (!lv.spawn) lv.spawn = DEFAULT_SPAWN;
  if (!lv.exitDoor) lv.exitDoor = 'frontDoor';
  if (!lv.lockedDoors) lv.lockedDoors = DEFAULT_LOCKED;
  if (lv.activePickups === undefined) lv.activePickups = DEFAULT_PICKUPS;
  if (!lv.candles) lv.candles = DEFAULT_CANDLES.slice(0, 4);
  if (!lv.monsterPos) lv.monsterPos = { x: 4.5, z: 19.5 };
  if (lv.timeLimit === undefined) lv.timeLimit = 0;
}
