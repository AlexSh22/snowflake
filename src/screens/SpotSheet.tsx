import { Linking, Text, View } from 'react-native';
import { bearing, compass } from '../analyse';
import { metres } from '../track';
import type { Place, Spot } from '../types';
import { Button, Icon, Sheet, u, web } from '../ui';
import { googlePlace } from './app';

const TYPE = { restaurant: 'מסעדה', cafe: 'בית קפה', bar: 'בר', hut: 'בקתה בהר', fast: 'אוכל מהיר' };
const KIND = { food: 'מקום לאכול', parking: 'חניה', toilets: 'שירותים', aid: 'עזרה רפואית' };
const CUISINE: Record<string, string> = {
  georgian: 'גאורגי', italian: 'איטלקי', pizza: 'פיצה', burger: 'המבורגר', regional: 'מקומי', local: 'מקומי', international: 'בינלאומי', european: 'אירופי', austrian: 'אוסטרי', german: 'גרמני',
  french: 'צרפתי', swiss: 'שווייצרי', asian: 'אסייתי', chinese: 'סיני', japanese: 'יפני', sushi: 'סושי', indian: 'הודי', mexican: 'מקסיקני', american: 'אמריקאי', steak_house: 'סטייקים', steak: 'סטייקים', grill: 'גריל', barbecue: 'על האש',
  italian_pizza: 'פיצה', chicken: 'עוף', breakfast: 'ארוחות בוקר', arab: 'ערבי', curry: 'קארי', hot_dog: 'נקניקיות', donut: 'דונאטס', noodle: 'נודלס', dessert: 'קינוחים', cocktail: 'קוקטיילים', beer: 'בירה', fish_and_chips: 'פיש אנד צ׳יפס',
  kebab: 'קבב', sandwich: 'כריכים', coffee_shop: 'קפה', cake: 'עוגות', pancake: 'פנקייקים', crepe: 'קרפים', fondue: 'פונדו', savoyard: 'סבויארדי', tyrolean: 'טירולי', seafood: 'פירות ים', fish: 'דגים', vegetarian: 'צמחוני', pasta: 'פסטה', bulgarian: 'בולגרי', turkish: 'טורקי', ice_cream: 'גלידה', spanish: 'ספרדי', soup: 'מרקים', bavarian: 'בווארי', russian: 'רוסי', ukrainian: 'אוקראיני', mediterranean: 'ים תיכוני', thai: 'תאילנדי',
};
/** "מסעדה, גאורגי". Kinds of food without a Hebrew word are left out. */
export const about = (p: Spot) => {
  const food = [...new Set((p.cuisine ?? '').split(/[;,]/).map((c) => CUISINE[c.trim().toLowerCase()]).filter(Boolean))].slice(0, 3);
  return [p.type ? TYPE[p.type] : KIND[p.kind], ...food].join(', ');
};
const DAY: [RegExp, string][] = [[/\bMo\s*-\s*Su\b/g, 'כל יום'], [/\bSu\b/g, 'א׳'], [/\bMo\b/g, 'ב׳'], [/\bTu\b/g, 'ג׳'], [/\bWe\b/g, 'ד׳'], [/\bTh\b/g, 'ה׳'], [/\bFr\b/g, 'ו׳'], [/\bSa\b/g, 'שבת'], [/\bPH\b/g, 'חג'], [/\boff\b|\bclosed\b/g, 'סגור']];
/** Opening hours line by line. Each time range keeps its own left-to-right order. */
export const hours = (text: string) => (text.trim() === '24/7' ? ['פתוח תמיד'] : text.split(';').map((part) => DAY.reduce((s, [a, b]) => s.replace(a, b), part.trim()).replace(/\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/g, (x) => `\u2066${x.replace(/\s/g, '')}\u2069`)).filter(Boolean).slice(0, 5));

type Props = { spot: Spot | null; from: Place | null; onClose: () => void; onRoute?: (p: Spot) => void; onShare: (p: Spot) => void };
/** What is known about a place on the map, and ways to learn more. */
export function SpotSheet({ spot: p, from, onClose, onRoute, onShare }: Props) {
  if (!p) return <Sheet open={false} onClose={onClose}><View /></Sheet>;
  const open = (url: string) => void Linking.openURL(url).catch((e) => console.warn('open:', e));
  const far = from && metres(from, p), phone = p.phone?.split(/[;,]/)[0].replace(/[^\d+]/g, '');
  return (
    <Sheet open onClose={onClose} footer={<Button label="סגירה" onPress={onClose} />}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Icon name={p.kind === 'food' ? (p.type === 'bar' ? 'bar' : p.type === 'cafe' ? 'food' : 'eat') : p.kind} size={34} />
        <View style={{ flex: 1, alignItems: 'flex-start' }}>
          <Text accessibilityRole="header" style={u.title}>{p.name || about(p)}</Text>
          <Text style={u.text}>{[p.name && about(p), p.local].filter(Boolean).join(' · ') || 'השם לא רשום במפה'}</Text>
        </View>
      </View>
      {!!p.about && <Text style={u.text}>{p.about}</Text>}
      {!!p.hours && <View><Text style={u.itemTitle}>שעות פתיחה</Text>{hours(p.hours).map((h, i) => <Text key={i} style={u.text}>{h}</Text>)}<Text style={u.itemDetail}>לפי OpenStreetMap. כדאי לוודא לפני שיוצאים.</Text></View>}
      {from && far != null && far < 50000 && <Text style={u.itemTitle}>{`${far < 950 ? `${Math.round(far / 10) * 10} מ׳` : `${(far / 1000).toFixed(1)} ק״מ`} מכם${far > 20 ? `, לכיוון ${compass(bearing(from, p))}` : ''}, בקו ישר`}</Text>}
      {onRoute && <Button label="מסלול לשם" kind="go" onPress={() => onRoute(p)} />}
      <Button label={p.kind === 'food' ? 'תמונות וביקורות בגוגל' : 'גוגל מפות'} icon="map" onPress={() => open(googlePlace(p))} />
      <View style={u.row}>
        {!!p.web && <View style={u.half}><Button label="אתר" icon="web" onPress={() => open(p.web!)} /></View>}
        {!!phone && phone.length > 5 && <View style={u.half}><Button label={web ? 'טלפון' : 'חיוג'} icon="phone" onPress={() => open(`tel:${phone}`)} /></View>}
        <View style={u.half}><Button label="שליחה" icon="send" onPress={() => onShare(p)} /></View>
      </View>
    </Sheet>
  );
}
