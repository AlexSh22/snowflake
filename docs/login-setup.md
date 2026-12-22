# הפעלת התחברות וטיול משותף

> **מצב נוכחי:** הפרויקט ב-Supabase כבר קיים (Frankfurt), הטבלאות מוכנות והאפליקציה מחוברת אליו. נשאר רק לוודא שהמתג **Allow anonymous sign-ins** דלוק: [הגדרות הכניסה](https://supabase.com/dashboard/project/crdpxbewvqtddousatud/auth/providers). שאר המדריך נחוץ רק לכניסה עם Google או Facebook, או להקמת פרויקט חדש.
>
> בתוכנית החינמית Supabase עשויה להשהות פרויקט אחרי שבוע בלי שימוש. לפני טיול פותחים את האפליקציה, ואם השיתוף לא עובד מפעילים את הפרויקט מחדש בלוח הבקרה.

> **הדרך הקצרה: כניסה עם שם וקוד.** ההגדרה נעשית פעם אחת, רק על ידי בעל האפליקציה. החברים כותבים שם וקוד טיול בתוך האפליקציה, בלי הרשמה ובלי סיסמה.
>
> 1. סעיף 1: פרויקט חינמי ב־Supabase.
> 2. סעיף 2: יצירת הטבלאות.
> 3. ב־Supabase: ‏**Authentication ← Sign In / Providers** (?), מפעילים **Allow anonymous sign-ins** ושומרים.
> 4. סעיף 6: חיבור ל־GitHub.
>
> סעיפים 3, 4 ו־5 נחוצים רק אם רוצים גם כפתורי Google או Facebook. במקרה כזה מוסיפים ב־GitHub עוד משתנה, `EXPO_PUBLIC_LOGIN_PROVIDERS`, עם הערך `google` או `google,facebook`.

האפליקציה עובדת גם בלי כל זה. ההגדרה כאן מוסיפה התחברות עם Google ועם Facebook, ושיתוף נקודות, תמונות, מיקום וסיכומי יום עם חברים.

- אפשר לעשות הכול מהדפדפן בטלפון, אבל במחשב נוח יותר. בטלפון כדאי לבחור בתפריט הדפדפן "אתר לשולחן העבודה".
- אפשר להתחיל רק עם Google (שלבים 1–4 ו־6) ולהוסיף את Facebook אחר כך.
- שמות הכפתורים באתרים האלה משתנים מדי פעם. **הסימן (?) מציין שם שלא הצלחנו לאמת מול התיעוד העדכני.** אם הוא לא מופיע, חפשו את השם הקרוב ביותר.

## מה מותר לפרסם ומה סודי

| ערך | איפה הוא נמצא | מותר לפרסם? |
|---|---|---|
| Project URL ‏(`https://….supabase.co`) | Supabase | כן, הוא נכנס לאפליקציה |
| Publishable key ‏(`sb_publishable_…`), או `anon` הישן | Supabase | כן, הוא נכנס לאפליקציה. ההרשאות במסד הנתונים הן ששומרות על המידע |
| Google Client ID, ‏Facebook App ID | Google, ‏Facebook | כן |
| **Secret key ‏(`sb_secret_…`) או `service_role`** | Supabase | **לא. עוקף את כל ההרשאות. לא צריך אותו בכלל** |
| **Google Client secret** | Google | **לא. מקלידים רק ב־Supabase** |
| **Facebook App secret** | Facebook | **לא. מקלידים רק ב־Supabase** |
| **סיסמת מסד הנתונים** | Supabase | **לא. שומרים במנהל הסיסמאות** |

את הערכים הסודיים לא שמים ב־GitHub, לא בקוד ולא בצ'אט, גם לא בצ'אט עם Claude. אם סוד נחשף, יוצרים חדש באתר שממנו הגיע ומבטלים את הישן.

## 1. פרויקט חינמי ב־Supabase

1. נכנסים ל־<https://supabase.com/dashboard> ונרשמים (אפשר עם GitHub).
2. לוחצים **New project** (?), בוחרים את התוכנית **Free**, שם כמו `snowflake`, ואזור באירופה.
3. יוצרים סיסמה למסד הנתונים ושומרים אותה במנהל הסיסמאות. האפליקציה לא משתמשת בה.
4. לוחצים **Create new project** (?) ומחכים כמה דקות.

## 2. יצירת הטבלאות

1. פותחים את הקובץ [`supabase/migrations/20261222000000_trips.sql`](../supabase/migrations/20261222000000_trips.sql) ב־GitHub ומעתיקים את כולו עם סמל ההעתקה (**Copy raw file**).
2. ב־Supabase פותחים **SQL Editor** בתפריט הצד, מדביקים הכול ולוחצים **Run** (?).
3. אם מופיעה אזהרה שהפקודות משנות את המסד, מאשרים. בסוף צריכה להופיע הודעת הצלחה.

מריצים פעם אחת בלבד. אם יש שגיאה באמצע, שום דבר לא נשמר ואפשר להריץ שוב. השגיאה `already exists` אומרת שזה כבר רץ. אם יתווספו בעתיד קבצים לתיקייה `supabase/migrations`, מריצים כל קובץ חדש לפי הסדר.

## 3. כתובות החזרה

ב־Supabase: **Authentication ← URL Configuration**.

1. ב־**Site URL** כותבים ושומרים:

   ```
   https://alexsh22.github.io/snowflake/
   ```

2. ב־**Redirect URLs** מוסיפים את שתי השורות, כל אחת בנפרד:

   ```
   snowflake://**
   https://alexsh22.github.io/snowflake/**
   ```

הראשונה מחזירה לאפליקציה באנדרואיד, השנייה לאתר.

## 4. Google

קודם מעתיקים את כתובת ה־callback: ב־Supabase פותחים **Authentication ← Sign In / Providers ← Google** ומעתיקים את הכתובת שמופיעה שם. היא נראית כך, עם המזהה של הפרויקט שלכם:

```
https://<project-ref>.supabase.co/auth/v1/callback
```

ואז ב־Google:

1. נכנסים ל־<https://console.cloud.google.com/> ויוצרים פרויקט חדש בשם `Snowflake`.
2. בחיפוש למעלה מקלידים **Google Auth Platform** ופותחים. לוחצים **Get started** (?) וממלאים שם אפליקציה וכתובת מייל. בסוג הקהל (**Audience**) בוחרים **External**. לא Personal: אי אפשר לשנות אותו אחר כך.
3. ב־**Data Access** מוודאים שיש רק `openid`, ‏`userinfo.email` ו־`userinfo.profile`. לא מוסיפים שום דבר נוסף, כי הרשאות אחרות עלולות לדרוש אימות של Google.
4. ב־**Audience** לוחצים **Publish app**, כדי שכל החברים יוכלו להתחבר.
5. ב־**Clients** יוצרים OAuth client חדש ובוחרים בסוג **Web application**. זה הסוג הנכון גם בשביל אנדרואיד, כי ההתחברות עוברת דרך הדפדפן.
   - **Authorized JavaScript origins**: ‏`https://alexsh22.github.io`
   - **Authorized redirect URIs**: כתובת ה־callback שהעתקתם מ־Supabase, בדיוק כמו שהיא.
6. לוחצים **Create**. חוזרים ל־Supabase, למסך של Google, מפעילים אותו, מדביקים שם את **Client ID** ואת **Client secret** ושומרים.

במסך ההתחברות Google יציג את הכתובת `….supabase.co`. זה תקין.

## 5. Facebook

צריך חשבון Facebook רגיל. בפעם הראשונה Facebook עשוי לבקש להירשם כמפתחים ולאמת טלפון או מייל.

1. נכנסים ל־<https://developers.facebook.com/apps> ולוחצים **Create App**.
2. כותבים שם (`Snowflake`) ומייל. כמקרה שימוש (**Use case**) בוחרים באפשרות של Facebook Login: ‏**Authenticate and request data from users with Facebook Login**. אם שואלים על Business portfolio (?), בוחרים שלא לחבר כרגע.
3. בתפריט הצד: **Use cases**, ואז לוחצים על Facebook Login (או על סמל העיפרון).
   - בהרשאות מוודאים ש־`public_profile` וגם `email` קיימים. אם `email` חסר, לוחצים לידו **Add**. בלי `email` ההתחברות עלולה להיכשל.
   - ב־**Settings** של Facebook Login, בשדה **Valid OAuth Redirect URIs**, מדביקים את כתובת ה־callback מ־Supabase (אותה כתובת כמו ב־Google) ושומרים.
4. ב־**Settings ← Basic** נמצאים **App ID** ו־**App Secret** (לוחצים **Show**).
5. ב־Supabase: ‏**Authentication ← Sign In / Providers ← Facebook**. מפעילים, מדביקים את ה־App ID בשדה **Facebook Client ID** ואת ה־App Secret בשדה **Facebook Client Secret**, ולוחצים **Save**.

### להוסיף חבר

כל עוד האפליקציה ב־Facebook במצב **Development**, רק מי שיש לו תפקיד בה יכול להתחבר. לקבוצת חברים קטנה זה מספיק, ואין צורך בבדיקה של Facebook.

1. פותחים **App Roles ← Roles** ולוחצים **Add People** (?).
2. בוחרים **Tester**, ומחפשים את החבר לפי שם או שם משתמש ב־Facebook.
3. החבר מאשר את ההזמנה בהתראות של Facebook. ייתכן שיתבקש קודם להירשם כמפתח.

עד שהחבר מאשר, ההתחברות שלו תיכשל. מי שלא רוצה להתעסק עם זה יכול פשוט להתחבר עם Google.

### ומה עם Instagram?

ל־Instagram אין התחברות לחשבונות אישיים. ה־API שלו פתוח רק לחשבונות מקצועיים (עסק או יוצר), ולכן הוא לא נמצא באפליקציה.

## 6. חיבור ל־GitHub

1. ב־Supabase לוחצים **Connect** (או **Settings ← API Keys**) ומעתיקים את **Project URL** ואת **Publishable key**.
2. ב־GitHub, במאגר `AlexSh22/snowflake`: ‏**Settings ← Secrets and variables ← Actions**, ואז הלשונית **Variables** (לא Secrets).
3. לוחצים **New repository variable** פעמיים:

   | Name | Value |
   |---|---|
   | `EXPO_PUBLIC_SUPABASE_URL` | ה־Project URL, עד `.supabase.co` ובלי שום דבר אחריו |
   | `EXPO_PUBLIC_SUPABASE_KEY` | ה־Publishable key. **לא** מפתח שמתחיל ב־`sb_secret_` ולא `service_role` |

4. בלשונית **Actions** פותחים את **Build APK**, לוחצים **Run workflow** ומאשרים. אותו דבר עם **Web**.
5. כששניהם ירוקים, מתקינים את ה־APK החדש ומרעננים את האתר. הערכים נכנסים בזמן הבנייה, ולכן APK ישן לא יציע התחברות.

## 7. בדיקה

1. מתחברים עם Google באתר ובאפליקציה.
2. יוצרים טיול ושולחים לחבר את הקוד בן 10 התווים. מי שיש לו את הקוד יכול להצטרף, אז לא מפרסמים אותו.
3. מוודאים שנקודה שאחד שיתף מופיעה אצל השני.

| מה רואים | מה לבדוק |
|---|---|
| `redirect_uri_mismatch` ב־Google | ה־callback בשלב 4 חייב להיות זהה תו בתו |
| Facebook חוסם את הכתובת | **Valid OAuth Redirect URIs** בשלב 5 |
| אחרי ההתחברות באפליקציה נפתח האתר | חסר `snowflake://**` בשלב 3 |
| Facebook אומר שהאפליקציה לא זמינה | החבר עוד לא אישר את התפקיד |
| אין כפתורי התחברות | המשתנים בשלב 6, ואז להריץ שוב את הבנייה |
| הכול הפסיק לעבוד אחרי תקופה בלי שימוש | Supabase משהה פרויקט חינמי שכמעט לא היה בשימוש במשך שבוע. נכנסים ל־Dashboard ולוחצים **Resume project**. כדאי לבדוק יום לפני הטיול |

## מה החברים רואים

- רק חברי הטיול רואים את הנקודות, התמונות, המיקום וסיכומי היום שלו. כתובת המייל לא מוצגת לחברים.
- נשמר רק המיקום האחרון של כל אחד, בלי היסטוריה.
- ביציאה מהטיול נמחקים המיקום וסיכומי היום. נקודות ותמונות ששיתפתם נשארות אצל האחרים, לכן מי שרוצה למחוק אותן עושה זאת לפני היציאה. כשהאחרון יוצא, הטיול נמחק.
- תמונה שמשותפת מהאנדרואיד נשלחת כמו שהיא, וייתכן שהמצלמה שמרה בתוכה את מקום הצילום.
- בעל הפרויקט ב־Supabase יכול לראות את כל המידע דרך ה־Dashboard.

מקורות: [Google ב־Supabase](https://supabase.com/docs/guides/auth/social-login/auth-google), [Facebook ב־Supabase](https://supabase.com/docs/guides/auth/social-login/auth-facebook), [כתובות חזרה](https://supabase.com/docs/guides/auth/redirect-urls), [מפתחות](https://supabase.com/docs/guides/api/api-keys), [קהל ב־Google](https://support.google.com/cloud/answer/15549945), [השהיית פרויקט](https://supabase.com/docs/guides/platform/free-project-pausing).
