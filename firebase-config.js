// 1) Replace these values with your Firebase project's Web App configuration.
// Firebase Console > Project settings > General > Your apps > Web app.
window.CAMPUSCART_FIREBASE_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const cfg = window.CAMPUSCART_FIREBASE_CONFIG;
window.campusCartFirebaseReady = Boolean(
  cfg && cfg.apiKey && cfg.apiKey !== "YOUR_API_KEY" &&
  cfg.projectId && cfg.projectId !== "YOUR_PROJECT_ID"
);
if (window.campusCartFirebaseReady) {
  firebase.initializeApp(cfg);
  window.ccAuth = firebase.auth();
  window.ccDb = firebase.firestore();
}
