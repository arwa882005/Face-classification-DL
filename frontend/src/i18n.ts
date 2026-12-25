export type Lang = 'en' | 'ar'

const en = {
  photos: 'Photos', people: 'People', review: 'Review', person: 'Person {n}', addName: 'Add name',
  search: 'Search people', noMatch: 'No one by that name', close: 'Close', previous: 'Previous', next: 'Next',
  showFaces: 'Show faces', hideFaces: 'Hide faces', inPhoto: 'In this photo',
  noFaces: 'No faces found', theme: 'Theme', language: 'Language', settings: 'Appearance',
  porcelain: 'Porcelain', warm: 'Warm Studio', midnight: 'Midnight', sage: 'Sage',
  emptyTitle: 'Your people will appear here', emptyText: 'Import photos to begin.',
  offline: 'The app is not responding. Check that it is still running.', retry: 'Try again',
  missing: 'Photo unavailable', of: '{a} of {b}', addedOn: 'Added {date}', save: 'Save', name: 'Name',
}
const ar: typeof en = {
  photos: 'الصور', people: 'الأشخاص', review: 'المراجعة', person: 'شخص {n}', addName: 'إضافة اسم',
  search: 'البحث عن شخص', noMatch: 'لا يوجد شخص بهذا الاسم', close: 'إغلاق', previous: 'السابق', next: 'التالي',
  showFaces: 'إظهار الوجوه', hideFaces: 'إخفاء الوجوه', inPhoto: 'في هذه الصورة',
  noFaces: 'لا توجد وجوه', theme: 'المظهر', language: 'اللغة', settings: 'العرض',
  porcelain: 'بورسلان', warm: 'استوديو دافئ', midnight: 'منتصف الليل', sage: 'مريمية',
  emptyTitle: 'سيظهر الأشخاص هنا', emptyText: 'استورد صورًا للبدء.',
  offline: 'التطبيق لا يستجيب. تأكد من أنه لا يزال يعمل.', retry: 'إعادة المحاولة',
  missing: 'الصورة غير متاحة', of: '{a} من {b}', addedOn: 'أضيفت في {date}', save: 'حفظ', name: 'الاسم',
}
export type Key = keyof typeof en
const words = { en, ar }

export function translate(lang: Lang, key: Key, values: Record<string, string | number> = {}) {
  return words[lang][key].replace(/\{(\w+)\}/g, (_, k) =>
    typeof values[k] === 'number' ? number(lang, values[k]) : String(values[k] ?? ''))
}

export const number = (lang: Lang, n: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en').format(n)

const nouns = {
  others: {
    en: { one: '{n} face not grouped', other: '{n} faces not grouped' },
    ar: { one: 'وجه واحد غير مصنّف', two: 'وجهان غير مصنّفين', few: '{n} وجوه غير مصنّفة', many: '{n} وجهًا غير مصنّف', other: '{n} وجه غير مصنّف' },
  },
  photo: {
    en: { one: '{n} photo', other: '{n} photos' },
    ar: { zero: 'لا صور', one: 'صورة واحدة', two: 'صورتان', few: '{n} صور', many: '{n} صورة', other: '{n} صورة' },
  },
}
export function count(lang: Lang, noun: keyof typeof nouns, n: number) {
  const forms = nouns[noun][lang] as Record<string, string>
  return (forms[new Intl.PluralRules(lang).select(n)] ?? forms.other).replace('{n}', number(lang, n))
}

export const day = (lang: Lang, iso: string) =>
  new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
