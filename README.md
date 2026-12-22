# Snowflake

אפליקציית אנדרואיד לטיול סקי, לשימוש משותף עם חברים.

זו גרסת בדיקה. היא מקליטה מסלול GPS גם כשהמסך נעול, מצלמת תמונות עם מיקום ושומרת הכול בטלפון.

## התקנה

פתחו את **Releases** בטלפון, הורידו את `snowflake.apk` מהגרסה האחרונה ואשרו התקנה ממקור לא מוכר.
אחר כך, בהגדרות האפליקציה, בחרו סוללה ואז "ללא הגבלה".

## Development

Expo SDK 58, React Native, SQLite. Every push builds an APK (`.github/workflows/apk.yml`) and adds it to Releases.

    npm ci
    npm run typecheck
    npm test

The APK is signed with the public test key of the Expo template. Use a private key before giving the app to anyone beyond friends.
