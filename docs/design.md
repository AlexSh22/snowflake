# Design notes

Where things are, for whoever changes the app next.

- **Buttons** (`src/ui.tsx`): `Button` has three kinds: `go` (one main action per screen), `plain`, `stop` (delete, leave, emergency). The icon follows from the label; pass `icon` to override it. `busy` shows a turning flake and blocks a second tap. Targets are at least 44 px, main ones 54 px.
- **Motion** (`src/motion.tsx`): all of it goes through these helpers, which respect the switch in Settings, the phone's "reduce motion", and the app being in the background. `Enter` for appearing, `Press` for buttons, `useLoop` for repeating, `useSweep` for a value that runs from 0 to 1 once.
- **Side panel** (`src/screens/Drawer.tsx`): weather, packing and settings are ordinary `Tab` values without a tab button. Emergency also has a button in the header, so it is never more than one tap away.
- **Login window** (`src/screens/Welcome.tsx`): opens once by itself, or from an invitation link `#join-CODE` on the web. Location sharing is asked separately and is off until someone agrees.
- **Charts and replay** (`src/chart.ts`, `src/Charts.tsx`, `src/screens/Replay.tsx`): the sums are plain functions with tests; the components only draw. Breaks longer than a minute are shortened in a replay.
- **Share pictures** (`src/card.ts`): one SVG text for Android and the web. `src/picture.tsx` turns it into a JPEG. The day card holds the route's shape but no coordinates. Anything typed by a person must go through `esc`.
- **Sharing to an app** (`src/screens/share-to.ts`): Android opens WhatsApp, Instagram or Facebook directly. A new app also needs its package name in `app.json`, or Android reports it as not installed. A browser can only open the phone's share window.
- **Right to left**: the app is always RTL. Maps, charts and pictures set `direction: 'ltr'` on their own container.
