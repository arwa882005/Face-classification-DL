export type Lang = 'en' | 'ar'

const en = {
  // navigation
  library: 'Library', faces: 'Face Management', other: 'Other', allPhotos: 'All Photos', people: 'People', favoritePhotos: 'Favorite Photos',
  favoritePeople: 'Favorite People', recent: 'Recently Added', review: 'Review Matches',
  settings: 'Settings', import: 'Import Photos', menu: 'Menu', collapse: 'Hide sidebar labels', expand: 'Show sidebar labels',
  // common
  person: 'Person {n}', close: 'Close', cancel: 'Cancel', done: 'Done', save: 'Save', undo: 'Undo', back: 'Back', more: 'More', select: 'Select', selected: '{n} selected',
  previous: 'Previous', next: 'Next', retry: 'Try again', failed: 'That did not work. Nothing was changed.', undone: 'Undone',
  offline: 'The app is not responding. Check that it is still running.', gone: 'This person is no longer in the library.',
  // people
  search: 'Search', noMatch: 'No one by that name', favorites: 'Favorites', everyone: 'Everyone',
  rename: 'Rename', nameLabel: 'Name', merge: 'Merge', mergeWith: 'Merge with…', favorite: 'Add to favorites', unfavorite: 'Remove from favorites',
  noPeople: 'People will appear here', noPeopleText: 'Import photos and the faces in them are grouped for you.',
  noFavoritePeople: 'No favorite people yet', noFavoritePeopleText: 'Use the heart on a person’s page to keep them here.',
  moveTo: 'Move to…', newPerson: 'New person', notHere: 'Not this person', choosePerson: 'Choose a person', mergeTitle: 'Merge {name} with',
  // groups
  groups: 'Groups', noGroups: 'Groups will appear here', noGroupsText: 'A group is made when a photo shows two or more people.', plus: '+{n}',
  goneGroup: 'This group is no longer in the library.', onlyThem: 'Only them', withOthers: 'With others', notTogether: 'No photos of them together', together: 'Photos together',
  // photos
  noPhotos: 'Start with your photos', noPhotosText: 'Drop them anywhere in this window.', noFavorites: 'No favorite photos yet',
  noFavoritesText: 'Use the heart while viewing a photo to keep it here.',
  delete: 'Delete', deleteTitle: 'Delete {photos}?', deleteText: 'Removed from FaceOrganizer only. The originals on your computer are not changed.', didDelete: 'Deleted',
  // viewer
  showFaces: 'Show faces', hideFaces: 'Hide faces', info: 'Information', noFaces: 'No faces found', notAnalysed: 'Not analysed yet', notReadable: 'This photo could not be analysed',
  missing: 'Photo unavailable', of: '{a} of {b}', addedOn: 'Added {date}', viewAll: 'View all photos of this person', setCover: 'Set as cover photo',
  renamePerson: 'Rename person', favPerson: 'Add to favorite people', unfavPerson: 'Remove from favorite people', assignOther: 'Assign to another person…',
  notPerson: 'This is not this person', assign: 'Assign to a person…', makePerson: 'Create a new person…', showPhoto: 'Show photo', notGrouped: 'Not grouped', file: 'File', size: 'Size',
  // review
  same: 'Same person', different: 'Different person', unsure: 'Not sure', question: 'Is this the same person?', assignElse: 'Someone else…', left: '{n} left',
  details: 'Details', caughtUp: 'All caught up', caughtUpText: 'There are no matches to review.', again: 'Look at them again', setAside: 'Set aside as not sure: {n}',
  distance: 'Distance {d}. A lower number means the faces look more alike.', scale: 'Faces are grouped automatically up to {g}. You are asked about pairs up to {v}.',
  scaleGrouped: 'Below {s} is a close match. Between {s} and {g} a face is grouped, but worth checking.',
  // import
  drop: 'Drop photos to import', dropHere: 'Drop photos here', choosePhotos: 'Choose photos', chooseFolder: 'Choose a folder', local: 'Photos stay on this computer.',
  uploading: 'Importing {a} of {b}', loading: 'Preparing', detecting: 'Finding faces · {a} of {b}', embedding: 'Comparing faces', grouping: 'Grouping people',
  finished: 'Your library is ready', background: 'You can keep browsing while this runs.', waiting: 'Find people in new photos', errorModels: 'The face models are missing. Run prepare_models.py, then try again.',
  errorUnknown: 'Finding people stopped unexpectedly. Your photos are safe.', skippedDuplicate: 'Already in your library: {n}', skippedBad: 'Could not be read: {names}', skippedLost: 'Not imported: {names}', moreNames: '{names} and {n} more',
  // settings
  theme: 'Theme', language: 'Language', porcelain: 'Porcelain', warm: 'Warm Studio', midnight: 'Midnight', sage: 'Sage',
  // messages
  didRename: 'Renamed', didCover: 'Cover photo updated', didMerge: 'Merged', didMove: 'Moved', didSplit: 'New person created', didRemove: 'Removed from this person',
  didAnswer: 'Answer saved',
}
const ar: typeof en = {
  library: 'المكتبة', faces: 'إدارة الوجوه', other: 'أخرى', allPhotos: 'كل الصور', people: 'الأشخاص', favoritePhotos: 'الصور المفضّلة',
  favoritePeople: 'الأشخاص المفضّلون', recent: 'المضافة حديثًا', review: 'مراجعة التطابقات',
  settings: 'الإعدادات', import: 'استيراد الصور', menu: 'القائمة', collapse: 'إخفاء أسماء الشريط الجانبي', expand: 'إظهار أسماء الشريط الجانبي',
  person: 'شخص {n}', close: 'إغلاق', cancel: 'إلغاء', done: 'تم', save: 'حفظ', undo: 'تراجع', back: 'رجوع', more: 'المزيد', select: 'تحديد', selected: 'المحدّد: {n}',
  previous: 'السابق', next: 'التالي', retry: 'إعادة المحاولة', failed: 'تعذّر تنفيذ ذلك. لم يتغيّر شيء.', undone: 'تم التراجع',
  offline: 'التطبيق لا يستجيب. تأكد من أنه لا يزال يعمل.', gone: 'لم يعد هذا الشخص في المكتبة.',
  search: 'بحث', noMatch: 'لا يوجد شخص بهذا الاسم', favorites: 'المفضّلة', everyone: 'الجميع',
  rename: 'إعادة تسمية', nameLabel: 'الاسم', merge: 'دمج', mergeWith: 'دمج مع…', favorite: 'إضافة إلى المفضّلة', unfavorite: 'إزالة من المفضّلة',
  noPeople: 'سيظهر الأشخاص هنا', noPeopleText: 'استورد صورًا وستُجمّع الوجوه التي فيها تلقائيًا.',
  noFavoritePeople: 'لا يوجد أشخاص مفضّلون بعد', noFavoritePeopleText: 'استخدم رمز القلب في صفحة الشخص لإبقائه هنا.',
  moveTo: 'نقل إلى…', newPerson: 'شخص جديد', notHere: 'ليس هذا الشخص', choosePerson: 'اختر شخصًا', mergeTitle: 'دمج {name} مع',
  groups: 'المجموعات', noGroups: 'ستظهر المجموعات هنا', noGroupsText: 'تتكوّن المجموعة عندما تظهر في الصورة وجوه شخصين أو أكثر.', plus: '+{n}',
  goneGroup: 'لم تعد هذه المجموعة في المكتبة.', onlyThem: 'هم فقط', withOthers: 'مع آخرين', notTogether: 'لا توجد صور تجمعهم', together: 'صورهم معًا',
  noPhotos: 'ابدأ بصورك', noPhotosText: 'أفلتها في أي مكان من هذه النافذة.', noFavorites: 'لا توجد صور مفضّلة بعد',
  noFavoritesText: 'استخدم رمز القلب أثناء عرض صورة لإبقائها هنا.',
  delete: 'حذف', deleteTitle: 'حذف {photos}؟', deleteText: 'الحذف من FaceOrganizer فقط. لن تتغيّر الملفات الأصلية على جهازك.', didDelete: 'تم الحذف',
  showFaces: 'إظهار الوجوه', hideFaces: 'إخفاء الوجوه', info: 'المعلومات', noFaces: 'لا توجد وجوه', notAnalysed: 'لم تُحلّل بعد', notReadable: 'تعذّر تحليل هذه الصورة',
  missing: 'الصورة غير متاحة', of: '{a} من {b}', addedOn: 'أضيفت في {date}', viewAll: 'عرض كل صور هذا الشخص', setCover: 'تعيين كصورة غلاف',
  renamePerson: 'إعادة تسمية الشخص', favPerson: 'إضافة إلى الأشخاص المفضّلين', unfavPerson: 'إزالة من الأشخاص المفضّلين', assignOther: 'إسناد إلى شخص آخر…',
  notPerson: 'ليس هذا هو الشخص', assign: 'إسناد إلى شخص…', makePerson: 'إنشاء شخص جديد…', showPhoto: 'عرض الصورة', notGrouped: 'غير مصنّف', file: 'الملف', size: 'الأبعاد',
  same: 'الشخص نفسه', different: 'شخص مختلف', unsure: 'لست متأكدًا', question: 'هل هذا هو الشخص نفسه؟', assignElse: 'شخص آخر…', left: 'المتبقي: {n}',
  details: 'التفاصيل', caughtUp: 'اكتملت المراجعة', caughtUpText: 'لا توجد تطابقات للمراجعة.', again: 'مراجعتها مرة أخرى', setAside: 'مؤجّلة لعدم التأكد: {n}',
  distance: 'المسافة {d}. كلما قلّ الرقم زاد التشابه بين الوجهين.', scale: 'تُجمّع الوجوه تلقائيًا حتى {g}. وتُسأل عن الأزواج حتى {v}.',
  scaleGrouped: 'ما دون {s} تطابق قوي. وبين {s} و{g} يُصنّف الوجه، لكنه يستحق التحقق.',
  drop: 'أفلت الصور لاستيرادها', dropHere: 'أفلت الصور هنا', choosePhotos: 'اختيار صور', chooseFolder: 'اختيار مجلد', local: 'تبقى الصور على هذا الجهاز.',
  uploading: 'استيراد {a} من {b}', loading: 'جارٍ التحضير', detecting: 'البحث عن الوجوه · {a} من {b}', embedding: 'مقارنة الوجوه', grouping: 'تجميع الأشخاص',
  finished: 'مكتبتك جاهزة', background: 'يمكنك متابعة التصفح أثناء ذلك.', waiting: 'البحث عن الأشخاص في الصور الجديدة', errorModels: 'نماذج الوجوه غير موجودة. شغّل prepare_models.py ثم أعد المحاولة.',
  errorUnknown: 'توقف البحث عن الأشخاص بشكل غير متوقع. صورك محفوظة.', skippedDuplicate: 'موجودة مسبقًا في مكتبتك: {n}', skippedBad: 'تعذّرت قراءتها: {names}', skippedLost: 'لم تُستورد: {names}', moreNames: '{names} و{n} غيرها',
  theme: 'المظهر', language: 'اللغة', porcelain: 'بورسلان', warm: 'استوديو دافئ', midnight: 'منتصف الليل', sage: 'مريمية',
  didRename: 'تمت إعادة التسمية', didCover: 'تم تحديث صورة الغلاف', didMerge: 'تم الدمج', didMove: 'تم النقل', didSplit: 'تم إنشاء شخص جديد', didRemove: 'أُزيل من هذا الشخص',
  didAnswer: 'تم حفظ الإجابة',
}
export type Key = keyof typeof en
export type Values = Record<string, string | number>
const words = { en, ar }

export const number = (lang: Lang, n: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en', { maximumFractionDigits: 3 }).format(n)

export const translate = (lang: Lang, key: Key, values: Values = {}) =>
  words[lang][key].replace(/\{(\w+)\}/g, (_, k) => typeof values[k] === 'number' ? number(lang, values[k]) : String(values[k] ?? ''))

/** Names joined the way the language does it. Each is isolated so Arabic and Latin names keep their order. */
export const listed = (lang: Lang, names: string[]) =>
  new Intl.ListFormat(lang, { type: 'conjunction' }).format(names.map(n => `\u2068${n}\u2069`))

const nouns = {
  photo: {
    en: { one: '{n} photo', other: '{n} photos' },
    ar: { zero: 'لا صور', one: 'صورة واحدة', two: 'صورتان', few: '{n} صور', many: '{n} صورة', other: '{n} صورة' },
  },
  people: {
    en: { one: '{n} person', other: '{n} people' },
    ar: { zero: 'لا أشخاص', one: 'شخص واحد', two: 'شخصان', few: '{n} أشخاص', many: '{n} شخصًا', other: '{n} شخص' },
  },
  face: {
    en: { one: '{n} face', other: '{n} faces' },
    ar: { zero: 'لا وجوه', one: 'وجه واحد', two: 'وجهان', few: '{n} وجوه', many: '{n} وجهًا', other: '{n} وجه' },
  },
}
export type Noun = keyof typeof nouns
export function count(lang: Lang, noun: Noun, n: number) {
  const forms = nouns[noun][lang] as Record<string, string>
  return (forms[new Intl.PluralRules(lang).select(n)] ?? forms.other).replace('{n}', number(lang, n))
}

const locale = (lang: Lang) => lang === 'ar' ? 'ar-EG' : 'en-GB'
export const day = (lang: Lang, iso: string) =>
  new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
export const month = (lang: Lang, iso: string) =>
  new Intl.DateTimeFormat(locale(lang), { month: 'long', year: 'numeric' }).format(new Date(iso))
