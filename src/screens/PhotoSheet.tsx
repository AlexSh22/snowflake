import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, StyleSheet, Text, View, type ImageStyle, type StyleProp } from 'react-native';
import { cloud } from '../cloud';
import * as files from '../files';
import { nearest } from '../osm';
import * as store from '../store';
import type { SkiMap } from '../types';
import { Action, Actions, ask, Button, C, flash, Sheet, u, when } from '../ui';
import { failed, googleMaps, useApp } from './app';
import { useFriends } from './trip-cloud';

export function LocalImage({ uri, style, contain }: { uri: string; style: StyleProp<ImageStyle>; contain?: boolean }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let on = true;
    files.showPhoto(uri).then((s) => { if (on) setSrc(s); }, () => {});
    return () => { on = false; };
  }, [uri]);
  return src ? <Image source={{ uri: src }} style={style} resizeMode={contain ? 'contain' : 'cover'} /> : <View style={style as object} />;
}

type Where = { lat: number | null; lng: number | null; alt: number | null };
export function placeText(map: SkiMap | null, p: Where) {
  if (p.lat == null || p.lng == null) return 'בלי מיקום';
  const way = nearest(map, { lat: p.lat, lng: p.lng });
  const parts = [way && `${way.level === 'lift' ? 'רכבל' : 'מסלול'} ${way.name}`, p.alt != null && `גובה ${Math.round(p.alt)} מ׳`].filter(Boolean);
  return parts.join(', ') || 'עם מיקום';
}

/** One opened photo, from this phone or from the group. */
export function PhotoSheet() {
  const app = useApp();
  const friends = useFriends();
  const [busy, setBusy] = useState(false);
  const open = app.photo;
  const close = () => app.openPhoto(null);
  const local = open && 'local' in open ? open.local : null;
  const shared = open && 'shared' in open ? open.shared : null;
  const p = local ?? shared;
  const place = useMemo(() => (p ? placeText(app.map, p) : ''), [app.map, p]);
  if (!p) return null;
  const at = p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null;
  const already = !!local && !!friends.shared?.photos.some((x) => x.mine && x.t === local.t);

  const share = () => {
    void (async () => {
      const uri = local ? await files.showPhoto(local.uri) : shared!.url;
      close();
      const way = at && nearest(app.map, at);
      app.setSharing({ type: 'photo', uri, title: way ? way.name : app.map?.name ?? 'Snowflake', detail: [way && app.map?.name, p.alt != null && `גובה ${Math.round(p.alt)} מ׳`, when(p.t)].filter(Boolean).join(', ') });
    })().catch(failed('השיתוף נכשל'));
  };
  const remove = () => {
    close();
    ask(local ? 'למחוק את התמונה?' : 'להסיר את התמונה מהקבוצה?', local ? (already ? 'אי אפשר לשחזר אותה. ההעתק ששותף בקבוצה יישאר שם.' : 'אי אפשר לשחזר אותה.') : undefined, [{
      label: local ? 'מחיקה' : 'הסרה', kind: 'stop', onPress: () => {
        if (!local) return void friends.act('ההסרה נכשלה', () => cloud.removePhoto(shared!.id));
        store.deletePhoto(local.id);
        try { files.dropPhoto(local.uri); } catch {}
        app.refresh();
        flash('התמונה נמחקה');
      },
    }]);
  };
  const toGroup = async () => {
    const group = friends.group!;
    close();
    if (await friends.upload(group, [local!.id])) flash('התמונה בדרך לאלבום');
  };

  return (
    <Sheet open onClose={close}>
      {local ? <LocalImage uri={local.uri} style={s.big} contain /> : <Image source={{ uri: shared!.url }} style={s.big} resizeMode="contain" />}
      <View>
        <Text style={u.title}>{when(p.t)}</Text>
        <Text style={u.text}>{shared ? `${shared.by}. ${place}` : place}</Text>
      </View>
      {local && !at && !already ? <Button label="סימון המקום במפה" icon="pin" kind="go" onPress={() => { close(); app.setLocating(local); app.setTab('map'); }} /> : <Button label="שיתוף" kind="go" onPress={share} disabled={busy} />}
      <Actions>
        {local && !at && !already && <Action icon="share" label="שיתוף" onPress={share} disabled={busy} />}
        {at && <Action icon="pin" label="הצגה במפה" word="במפה" onPress={() => { close(); app.showOnMap([at]); }} />}
        {at && <Action icon="map" label="פתיחה ב-Google Maps" word="Google Maps" onPress={() => void Linking.openURL(googleMaps(at))} />}
        {local && friends.group && <Action icon={already ? 'check' : 'friends'} label={already ? 'התמונה כבר באלבום' : `שיתוף עם הקבוצה ${friends.group.name}`} word={already ? 'באלבום' : 'לאלבום'} onPress={() => void toGroup()} disabled={busy || already} />}
        {(local || shared!.mine) && <Action icon="trash" label={local ? 'מחיקה' : 'הסרה מהקבוצה'} word={local ? 'מחיקה' : 'הסרה'} color={C.red} back="#FBE3E5" onPress={remove} disabled={busy} />}
      </Actions>
    </Sheet>
  );
}
const s = StyleSheet.create({ big: { width: '100%', height: 300, borderRadius: 12, backgroundColor: C.ink } });
