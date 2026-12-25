// فیلتر پایه فحاشی کامنت‌ها — لیست را همین‌جا نگه دارید و گسترش دهید.
// تطبیق روی متن نرمال‌شده انجام می‌شود (حذف اعراب، نیم‌فاصله، تکرار حروف و فاصله‌های اضافه).

const FA_WORDS = [
  'کیر', 'کسکش', 'کصکش', 'کونی', 'جنده', 'قحبه', 'مادرجنده', 'خواهرجنده',
  'حرامزاده', 'حرومزاده', 'پدرسوخته', 'مادرسگ', 'پدرسگ', 'سگپدر', 'بی‌ناموس', 'بیناموس',
  'بی‌شرف', 'بیشرف', 'کثافت', 'گه‌خور', 'گهخور', 'ریدم', 'برین',
  'دالاق', 'ممه', 'سکس', 'پورن', 'لاشی', 'اوبی', 'خایه', 'تخم‌سگ',
  'ننه‌سگ', 'عوضی', 'آشغال', 'احمق', 'خفه‌شو', 'خفهشو', 'گمشو', 'بروگمشو', 'مرتیکه',
  'زنازاده', 'ولدزنا', 'دیوث', 'قرمساق', 'پفیوز', 'بی‌غیرت', 'بیغیرت', 'نامرد',
];

const EN_WORDS = [
  'fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bastard',
  'asshole', 'dick', 'pussy', 'cunt', 'whore', 'slut', 'porn', 'sex', 'nigger', 'faggot',
  'retard', 'damn', 'wtf', 'stfu',
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, '') // اعراب عربی
    .replace(/‌/g, '') // نیم‌فاصله
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[^a-z0-9؀-ۿ\s]/g, ' ')
    .replace(/(.)\1{2,}/g, '$1$1') // تکرار کشیده حروف
    .replace(/\s+/g, ' ')
    .trim();
}

const FA_NORM = FA_WORDS.map((w) => normalize(w).replace(/\s/g, ''));
const EN_SET = new Set(EN_WORDS);

export function containsProfanity(text: string): boolean {
  if (!text) return false;
  const norm = normalize(text);
  const squashed = norm.replace(/\s/g, '');
  for (const w of FA_NORM) {
    if (w.length >= 2 && squashed.includes(w)) return true;
  }
  for (const token of norm.split(' ')) {
    if (EN_SET.has(token)) return true;
  }
  return false;
}

export const PROFANITY_ERROR =
  'کامنت شما به دلیل داشتن کلمات نامناسب ثبت نشد؛ لطفاً محترمانه بنویسید';
