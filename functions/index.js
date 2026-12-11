// Firebase Cloud Functions wiring for Quest Hub.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const admin = require('firebase-admin');
const { makeCore, UserError } = require('./core');

admin.initializeApp();
const XAI_API_KEY = defineSecret('XAI_API_KEY');
// Model name is a setting so it can change without code edits (firebase functions:config or .env).
const HELPER_MODEL = defineString('HELPER_MODEL', { default: 'grok-4.3' });
const HELPER_BASE_URL = defineString('HELPER_BASE_URL', { default: 'https://api.x.ai/v1' });

async function callModel(messages) {
  const res = await fetch(HELPER_BASE_URL.value() + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + XAI_API_KEY.value() },
    body: JSON.stringify({ model: HELPER_MODEL.value(), messages, max_tokens: 300, temperature: 0.4 })
  });
  if (!res.ok) throw new Error('Helper service ' + res.status + ': ' + (await res.text()).slice(0, 200));
  const j = await res.json();
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}

const core = makeCore(admin.firestore(), { callModel });

function wrap(name, extra) {
  return onCall(Object.assign({ region: 'us-central1', maxInstances: 20 }, extra || {}), async req => {
    const a = req.auth;
    const auth = a ? { uid: a.uid, email: (a.token.email || '').toLowerCase(), name: a.token.name || a.token.email || '' } : null;
    try { return await core[name](auth, req.data || {}); }
    catch (e) {
      if (e instanceof UserError) throw new HttpsError(e.code, e.message);
      console.error(name, e); throw new HttpsError('internal', 'Something went wrong. Please try again.');
    }
  });
}

exports.createClass = wrap('createClass');
exports.newJoinCode = wrap('newJoinCode');
exports.joinClass = wrap('joinClass');
exports.myClasses = wrap('myClasses');
exports.getClassPublic = wrap('getClassPublic');
exports.removeStudent = wrap('removeStudent');
exports.checkCode = wrap('checkCode');
exports.gameCall = wrap('gameCall');
exports.askHelper = wrap('askHelper', { secrets: [XAI_API_KEY], timeoutSeconds: 60 });
