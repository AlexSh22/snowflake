# Design notes

Where things are, for whoever changes the app next.

- **Buttons** (`src/ui.tsx`): `Button` has three kinds: `go` (one main action per screen), `plain`, `stop` (delete, leave, emergency). The icon follows from the label; pass `icon` to override it. `busy` shows a turning flake and blocks a second tap. Targets are at least 44 px, main ones 54 px.
- **Motion** (`src/motion.tsx`): all of it goes through these helpers, which respect the switch in Settings, the phone's "reduce motion", and the app being in the background. `Enter` for appearing, `Press` for buttons, `useLoop` for repeating, `useSweep` for a value that runs from 0 to 1 once.
- **Side panel** (`src/screens/Drawer.tsx`): weather, packing and settings are ordinary `Tab` values without a tab button. Emergency also has a button in the header, so it is never more than one tap away.
- **Login window** (`src/screens/Welcome.tsx`): opens once by itself, or from an invitation link `#join-CODE` on the web. Location sharing is asked separately and is off until someone agrees.
- **Charts and replay** (`src/chart.ts`, `src/Charts.tsx`, `src/screens/Replay.tsx`): the sums are plain functions with tests; the components only draw. Breaks longer than a minute are shortened in a replay.
- **Share pictures** (`src/card.ts`): one SVG text for Android and the web. `src/picture.tsx` turns it into a JPEG. The day card holds the route's shape but no coordinates. Anything typed by a person must go through `esc`.
- **Wallpaper** (`src/wallpaper.ts`, `src/screens/Studio.tsx`): one SVG text, three styles and two sizes. `tiles` lays out one to six photos. The phone size keeps the top calm for the clock. On Android the saved file is taken from a hidden full-size copy, because enlarging the preview blurs it.
- **The day as a story** (`src/screens/Story.tsx`): pages come from `src/day.ts`, which picks photos, highlights, the headline and the awards. There is no award for speed, on purpose. Awards need at least two people who shared the day.
- **Sharing to an app** (`src/screens/share-to.ts`): Android opens WhatsApp, Instagram or Facebook directly. A new app also needs its package name in `app.json`, or Android reports it as not installed. A browser can only open the phone's share window.
- **Right to left**: the app is always RTL. Maps, charts and pictures set `direction: 'ltr'` on their own container.
- **Photos from the gallery** (`src/screens/import.ts`): the time comes from the photo's EXIF, its file name, or the file date. The place comes from its own GPS, or from what this phone was recording at that moment (`src/match.ts`), and is left empty rather than guessed. Android hides the GPS of chosen photos from most apps, so the recording is the usual source.
- **Album size**: shared photos are at most 2048 px, with a separate 420 px preview, about 0.5 MB together, and carry no camera data. The free Supabase plan has 1 GB of storage and 5 GB of traffic a month, for all trips. To save traffic, `cloud.load` fetches photos, pins and members only when `groups.items_at` moved; positions do not move it.
- **Uploads** (`src/screens/trip-cloud.tsx`): a saved list, sent one photo at a time while the app is open. Android stops it in the background, and it continues at the next start.
