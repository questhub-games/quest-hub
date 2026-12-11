// Quest Hub configuration.
// MODE "mock" runs entirely in the browser (localStorage) for demos and automated tests.
// MODE "firebase" uses the real Firebase project once it exists.
window.QH_CONFIG = {
  MODE: (new URLSearchParams(location.search).get('mode')) || 'mock',
  APP_NAME: 'Quest Hub',
  // Defaults every new teacher starts with (each teacher can change these).
  DEFAULTS: {
    teacherTitle: 'Mr.',
    teacherLastName: 'Kilker',
    town: 'Cal-Wheat',
    school: 'Cal-Wheat'
  },
  // Filled in after the Firebase project is created.
  FIREBASE: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    appId: ''
  },
  FIREBASE_SDK: 'https://www.gstatic.com/firebasejs/10.12.2'
};
