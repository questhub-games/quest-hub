// Copies shared browser/server logic into the functions folder before deploy.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
fs.copyFileSync(path.join(root, 'public/js/shared.js'), path.join(root, 'functions/shared.js'));
console.log('shared.js synced');
