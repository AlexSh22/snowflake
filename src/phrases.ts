/** Everything the summary can say. Works offline: a phrase is chosen by what happened, and stays the same for the same day. */
export type Mood = {
  runs: number; down: number; km: number; photos: number; snow?: number | null; cold?: number | null; top?: number | null; rest?: number;
  /** Minutes after midnight. */ firstLift?: number | null; favourite?: { name: string; times: number } | null; friends?: number; days?: number;
};
/** Longer ones do not fit on the wallpaper. */
export const LONGEST = 34;

const ANY = ['הרגליים רועדות, החיוך נשאר', 'עוד ירידה אחת אחרונה. כן, בטח', 'באנו, גלשנו, ביקשנו מרק', 'הברכיים ביקשו לדבר איתנו', 'כוח המשיכה עשה את רוב העבודה', 'יצאנו קפואים, חזרנו מחייכים', 'ההר ניצח, אבל רק בנקודות', 'מי צריך מעלית כשיש רכבל', 'סקי עכשיו, מתיחות אחר כך', 'למעלה ברכבל, למטה בסטייל'];
const SNOW = ['ירד שלג. ירדנו גם אנחנו', 'ההר קיבל שמיכה חדשה', 'שלג טרי, תירוצים ישנים', 'תחזית: לבן, עם סיכוי לחיוכים'];
const COLD = ['האף קפא, מצב הרוח לא', 'קר בחוץ, חם בקפיטריה', 'שלוש שכבות ואפס חרטות'];
const HUGE = ['ההר ביקש מאיתנו הפסקה', 'הרכבל כבר מכיר אותנו בשם', 'מחר הרגליים יגישו תלונה', 'היום ההר עבד אצלנו'];
const FEW = ['איכות, לא כמות', 'זה היה רק החימום', 'קצת סקי, הרבה שוקו', 'מעט ירידות, הרבה סיפורים'];
const LUNCH = ['הפסקת צהריים ברמה אולימפית', 'גלשנו בין ארוחה לארוחה', 'באנו בשביל הסקי, נשארנו למרק'];
const EARLY = ['הרכבל עוד פיהק כשהגענו', 'הקדמנו אפילו את השמש. כמעט'];
const HIGH = ['קרובים לעננים, רחוקים מהמיילים', 'מכאן העולם נראה קטן יותר'];
const PICTURES = ['ההר יצא הכי טוב בתמונה', 'הנוף עשה את כל העבודה', 'באנו לגלוש, נשארנו לצלם', 'בלי פילטר. ככה זה נראה', 'תמונה אחת שווה אלף ירידות'];
const TOGETHER = ['באנו יחד, נפלנו לחוד', 'החבורה הכי רועשת ברכבל', 'חיכינו למטה. שוב. באהבה'];
const TRIP = ['מה שקורה בהר, נשאר בגלריה', 'הלכנו לסקי, חזרנו עם סיפורים', 'הרגליים סופרות ימים, הלב לא', 'כמה ימים, הר אחד, אפס חרטות'];
const QUIET = ['ההר מחכה. גם השוקו', 'גם מנוחה היא ספורט'];

/** All phrases that are true for this day, the most special ones first. */
export function phrases(m: Mood): string[] {
  const out: string[] = [];
  if ((m.days ?? 1) > 1) out.push(...TRIP);
  if (m.runs > 0) {
    if ((m.snow ?? 0) >= 5) out.push(...SNOW);
    if (m.favourite && m.favourite.times >= 3) out.push(`${m.favourite.name}, שוב ושוב ושוב`);
    if (m.down >= 5000 || m.runs >= 15) out.push(...HUGE);
    if ((m.cold ?? 0) <= -10) out.push(...COLD);
    if ((m.rest ?? 0) >= 60) out.push(...LUNCH);
    if (m.firstLift != null && m.firstLift <= 555) out.push(...EARLY);
    if ((m.top ?? 0) >= 3000) out.push(...HIGH);
    if (m.runs <= 3) out.push(...FEW);
    if ((m.friends ?? 0) >= 2) out.push(...TOGETHER);
    out.push(...ANY);
  }
  if (m.photos > 0 && (!m.runs || (m.days ?? 1) > 1)) out.push(...PICTURES);
  if (!out.length) out.push(...QUIET);
  return [...new Set(out)].filter((x) => [...x].length <= LONGEST);
}

const number = (key: string) => [...key].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)!) >>> 0, 7);
/** The same `key` always gives the same item, so a day does not change its words each time it is opened. */
export const pickOne = <T,>(list: T[], key: string): T => list[number(key) % list.length];
/** The phrase of the day: one of the few most special ones. */
export const phrase = (m: Mood, key: string) => pickOne(phrases(m).slice(0, 4), key);

const TOWERS: [number, string][] = [[828, 'בורג׳ ח׳ליפה'], [330, 'מגדל אייפל'], [187, 'מגדל עזריאלי העגול']];
/** The descent told in towers. Null for a small day. */
export function compare(down: number): string | null {
  const t = TOWERS.find(([h]) => down / h >= 2);
  if (!t) return null;
  const n = Math.floor(down / t[0]);
  return `ירדתם ${n === 2 ? 'פעמיים' : `${n} פעמים`} את הגובה של ${t[1]}`;
}

const MANY = {
  best: ['הרגעים הגדולים', 'על זה נדבר בארוחת הערב', 'ההר זוכר, גם אנחנו'],
  awards: ['טקס האוסקר של ההר', 'ועדת הפרסים התכנסה', 'והזוכים הם...'],
  end: ['נתראה מחר על ההר', 'מחר שוב? מחר שוב', 'עכשיו שוקו. מחר הר'],
  moment: ['רגע מהיום', 'עוצרים, נושמים, מצלמים', 'בשביל זה באנו', 'הנוף לא מאכזב', 'את זה שולחים למשפחה'],
  stop: ['מגיע לכם שוקו', 'הרגליים ביקשו הפסקה?', 'עוצרים רגע? יש רעיונות', 'זמן טוב למשהו חם'],
};
export const say = (what: keyof typeof MANY, key: string) => pickOne(MANY[what], key);
