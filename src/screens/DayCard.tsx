import { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { pickPhotos, type DayPhoto } from '../day';
import { Press } from '../motion';
import { C, Chip, Icon, u, type IconName } from '../ui';
import { dayOf, useApp } from './app';
import { shortDay, useDays, usePhotos } from './day-data';
import { LocalImage } from './PhotoSheet';

const Shot = ({ p }: { p: DayPhoto }) => (p.key[0] === 'm' ? <LocalImage uri={p.thumb} style={s.fill} /> : <Image source={{ uri: p.thumb }} style={s.fill} resizeMode="cover" />);
const Hill = () => (
  <Svg width="100%" height="100%" viewBox="0 0 160 120" preserveAspectRatio="xMidYMax slice">
    <Path d="M0 120V92L34 62 52 78 84 34 116 80 132 64 160 94V120z" fill="#3D84E6" /><Path d="M84 34L95 50 88 54 82 48 76 55 72 50z" fill="#fff" />
  </Svg>
);
/** A picture that opens something. */
function Tile({ label, note, icon, onPress, children }: { label: string; note: string; icon: IconName; onPress: () => void; children: React.ReactNode }) {
  return (
    <View style={u.half}>
      <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s.tile}>
        <View style={s.picture}>{children}<View style={s.badge}><Icon name={icon} size={24} color="#fff" width={2.4} /></View></View>
        <View style={s.words}><Text style={u.itemTitle}>{label}</Text><Text style={u.itemDetail}>{note}</Text></View>
      </Press>
    </View>
  );
}

/** The way into the evening summary. Without `day` any day can be chosen. */
export function DayCard({ day }: { day?: string }) {
  const { setStory, setStudio } = useApp();
  const days = useDays(), all = usePhotos();
  const [picked, setPicked] = useState<string | null>(null);
  const d = day ?? (picked && days.includes(picked) ? picked : days[0]);
  const few = useMemo(() => pickPhotos(all.filter((p) => dayOf(p.t) === d), 4), [all, d]);
  if (!d) return null;
  return (
    <View style={u.card}>
      <Text style={u.h2}>{`הסיכום של ${shortDay(d)}`}</Text>
      {!day && days.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {days.slice(0, 21).map((x) => <Chip key={x} label={shortDay(x)} on={x === d} onPress={() => setPicked(x)} />)}
        </ScrollView>
      )}
      <View style={u.row}>
        <Tile label="סיפור" note="היום בתנועה" icon="play" onPress={() => setStory(d)}>{few.length ? <Shot p={few[few.length - 1]} /> : <Hill />}</Tile>
        <Tile label="טפט" note="לטלפון או לסטורי" icon="image" onPress={() => setStudio(d)}>
          {few.length > 1 ? <View style={s.collage}>{few.map((p) => <View key={p.key} style={[s.part, few.length < 4 && { height: '100%' }, few.length === 3 && { flexBasis: '30%' }]}><Shot p={p} /></View>)}</View> : few.length ? <Shot p={few[0]} /> : <Hill />}
        </Tile>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  tile: { borderRadius: 14, overflow: 'hidden', backgroundColor: C.tint },
  picture: { height: 112, backgroundColor: C.blue, overflow: 'hidden' }, fill: { width: '100%', height: '100%' },
  collage: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 4, alignContent: 'stretch' }, part: { flexGrow: 1, flexBasis: '45%', height: '48%', borderRadius: 6, overflow: 'hidden', backgroundColor: '#3D84E6' },
  badge: { position: 'absolute', left: 8, bottom: 8, width: 42, height: 42, borderRadius: 21, backgroundColor: C.blue, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  words: { paddingHorizontal: 12, paddingVertical: 8, alignItems: 'flex-start' },
});
