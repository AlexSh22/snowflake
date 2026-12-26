import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Chip, u } from '../ui';
import { useApp } from './app';
import { shortDay, useDays } from './day-data';

/** The way into the evening summary. Without `day` any day can be chosen. */
export function DayCard({ day }: { day?: string }) {
  const { setStory, setStudio } = useApp();
  const days = useDays();
  const [picked, setPicked] = useState<string | null>(null);
  const d = day ?? (picked && days.includes(picked) ? picked : days[0]);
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
        <View style={u.half}><Button label="סיפור" icon="play" kind="go" onPress={() => setStory(d)} /></View>
        <View style={u.half}><Button label="טפט" icon="image" onPress={() => setStudio(d)} /></View>
      </View>
    </View>
  );
}
