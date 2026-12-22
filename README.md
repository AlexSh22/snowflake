# Snowflake

אפליקציה בעברית לטיול סקי וסנובורד עם חברים.

- **מפה**: הרים מוצללים וקווי גובה בגודאורי. בוחרים אתר סקי, והמסלולים והרכבלים נשמרים בטלפון. אפשר לראות איפה אתם ולסמן נקודות, למשל מקום מפגש.
- **הקלטה**: מסלול GPS עם מרחק, ירידה ומהירות. באנדרואיד ההקלטה ממשיכה גם כשהמסך נעול.
- **תמונות**: כל תמונה נשמרת עם המיקום שבו צולמה.
- **סיכום היום**: סיפור מונפש עם המסלול, התמונות ופרסים לחברים, וטפט לטלפון או תמונה לסטורי.
- **חברים**: טיול משותף עם נקודות, תמונות ומיקום. נכנסים עם שם וקוד טיול, בלי סיסמה.
- **עוד**: מזג אוויר, פרטים לשעת חירום ורשימת ציוד.

## התקנה באנדרואיד

1. פתחו בטלפון את [הגרסה האחרונה](https://github.com/AlexSh22/snowflake/releases/latest) והורידו את `snowflake.apk`.
2. פתחו את הקובץ ואשרו התקנה ממקור לא מוכר.
3. בהגדרות האפליקציה בחרו סוללה ואז **"ללא הגבלה"**. בלי זה הטלפון עלול לעצור את ההקלטה.

לפני היציאה להר בחרו את אתר הסקי כשיש אינטרנט, כדי שהמפה תישמר.

## בדפדפן

<https://alexsh22.github.io/snowflake/> פועל גם באייפון ובמחשב, עם כמה מגבלות:

- ההקלטה פועלת רק כשהדף פתוח והמסך דולק.
- צריך אינטרנט כדי לפתוח את הדף.
- הנתונים נשמרים בדפדפן. מחיקת נתוני הגלישה מוחקת גם אותם.

## בטיחות

זו אינה אפליקציית בטיחות. המפה, המיקום והתחזית עלולים להיות שגויים או לא מעודכנים. פעלו לפי השילוט וההנחיות באתר, ואל תסתמכו על האפליקציה במצב חירום.

נתוני המפה: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ברישיון ODbL. מזג האוויר: [Open-Meteo](https://open-meteo.com/), ברישיון CC BY 4.0.

## Development

Expo SDK 58, React Native and react-native-web, TypeScript.

    npm ci
    npm start            # development server
    npm run typecheck
    npm test
    npm run build:web    # the site, in dist/
    npm run e2e          # drives dist/ in Chromium; first: npx playwright install chromium

- `.github/workflows/apk.yml` builds the APK and adds it to Releases.
- `.github/workflows/pages.yml` tests the site and publishes it to the `gh-pages` branch. In the repository settings, under Pages, choose **Deploy from a branch**, `gh-pages`, `/ (root)`.
- Shared trips use the Supabase project in `src/cloud-config.ts`. To set up another one, see [docs/login-setup.md](docs/login-setup.md). The repository variables `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` override it. Both end up in the public app, so use the publishable key only.
- The APK is signed with the public test key of the Expo template. Anyone can sign an update with it, so use a private key before sharing the app beyond friends.

More: [testing](docs/testing.md), [design notes](docs/design.md), [database and login](docs/login-setup.md).
