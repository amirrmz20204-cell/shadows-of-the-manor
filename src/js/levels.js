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

export const LEVELS = [];
for (let c = 0; c < CHAPTERS.length; c++) {
  for (let l = 0; l < 6; l++) {
    const type = TYPES[(c + l) % TYPES.length];
    const target = type === 'find' ? (l % 3) + 1 : type === 'collect' ? 2 + (l % 3) : type === 'candles' ? 3 + (l % 3) : 1;
    const timeLimit = type === 'timer' ? 90 + c * 10 - l * 4 : type === 'chase' ? 0 : 0;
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
      collectKind: type === 'collect' ? 'battery' : null,
    });
  }
}