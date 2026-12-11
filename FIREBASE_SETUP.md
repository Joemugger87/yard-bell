# Yard Bell — Firebase Alert Setup

Replaces ntfy with Firebase Cloud Messaging so the receiver phone buzzes without another app.

## Steps

1. Create project at https://console.firebase.google.com
2. Add Web app — copy config
3. Create Firestore database (test mode for pilot)
4. Cloud Messaging → Web Push certificates → Generate key pair (VAPID public key)
5. Paste keys into `index.html` (YARDBELL_FIREBASE + YARDBELL_VAPID_KEY) and into `firebase-messaging-sw.js`
6. Set YARDBELL_YARD_ID (e.g. agadocktool)
7. Deploy hosting + functions (see FIREBASE_SETUP in repo artifacts)
8. On receiver phone: open app → Enable Firebase Alerts → Allow

## Flow

Driver check-in / HOT request → Firestore write → Cloud Function → FCM → receiver notification

## Cost

FCM free. Firestore free tier is enough for one yard. Cloud Functions need Blaze to deploy; free monthly quota applies.
