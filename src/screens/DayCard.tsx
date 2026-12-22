import { Text, View } from 'react-native';
import { Button, u } from '../ui';
import { dayOf, useApp } from './app';
import { useLastDay } from './day-data';

/** The way into the evening summary. */
export function DayCard({ day }: { day?: string }) {
  const { setStory, setStudio } = useApp();
  const latest = useLastDay();
  const d = day ?? latest;
  if (!d) return null;
  const name = d === dayOf(Date.now()) ? 'היום' : `${Number(d.slice(8))}.${Number(d.slice(5, 7))}`;
  return (
    <View style={u.card}>
      <Text style={u.h2}>{`הסיכום של ${name}`}</Text>
      <View style={u.row}>
        <View style={u.half}><Button label="סיפור" icon="play" kind="go" onPress={() => setStory(d)} /></View>
        <View style={u.half}><Button label="טפט" icon="image" onPress={() => setStudio(d)} /></View>
      </View>
    </View>
  );
}
