
const firebaseConfig = {
  apiKey: "AIzaSyBF3-_OfpJv-3Zjsj2fiAiX_IfxHThjMcA",
  authDomain: "campuscart-2f755.firebaseapp.com",
  databaseURL: "https://campuscart-2f755-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "campuscart-2f755",
  storageBucket: "campuscart-2f755.firebasestorage.app",
  messagingSenderId: "442258562680",
  appId: "1:442258562680:web:acacf14601fe97fb14d78d",
  measurementId: "G-Z3ZWEZ072Q"
};

firebase.initializeApp(firebaseConfig);

window.ccAuth = firebase.auth();
window.ccDb = firebase.firestore();
window.ccStorage = firebase.storage();
window.campusCartFirebaseReady = true;
