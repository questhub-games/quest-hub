// Quest Hub configuration.
// MODE "mock" runs entirely in the browser (localStorage) for demos and automated tests.
// MODE "firebase" uses the real Firebase project once it exists.
window.QH_CONFIG = {
  // Real sign-in on the live site; demo mode everywhere else (or force with ?mode=mock / ?mode=firebase).
  MODE: (new URLSearchParams(location.search).get('mode')) || (/\.(web\.app|firebaseapp\.com)$/.test(location.hostname) ? 'firebase' : 'mock'),
  APP_NAME: 'Quest Hub',
  // Defaults every new teacher starts with (each teacher can change these).
  DEFAULTS: {
    teacherTitle: 'Mr.',
    teacherLastName: 'Kilker',
    town: 'Cal-Wheat',
    school: 'Cal-Wheat',
    state: 'Iowa'
  },
  // Filled in after the Firebase project is created.
  // Firebase web settings are public by design; access is controlled by firestore.rules and the functions.
  FIREBASE: {
    apiKey: 'AIzaSyDU9fuE5_pi4otlY0G_SavSGvK7sYPKR4w',
    authDomain: 'quest-hub-ce143.firebaseapp.com',
    projectId: 'quest-hub-ce143',
    storageBucket: 'quest-hub-ce143.firebasestorage.app',
    messagingSenderId: '1049655587303',
    appId: '1:1049655587303:web:421da0f03e11ea1d9d4d42'
  },
  FIREBASE_SDK: 'https://www.gstatic.com/firebasejs/10.12.2'
};
