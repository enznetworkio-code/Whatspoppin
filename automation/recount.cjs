'use strict';

const {writeFileSync} = require('node:fs');

const project = 'whatspoppin-161cf';
const usersPath = `projects/${project}/databases/(default)/documents/users`;
const profiles = `https://firestore.googleapis.com/v1/${usersPath}`;
const accounts = new URL(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`);
accounts.searchParams.set('fields', 'users(localId,emailVerified,disabled)');

async function countRegisteredAccounts(token, request = fetch) {
  if (!token) throw new Error('Firebase credential unavailable');
  const headers = {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'};

  async function read(url, options, source) {
    const response = await request(url, {...options, headers, signal: AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error(`${source} returned HTTP ${response.status}`);
    return response.json();
  }

  let count = 0;
  let pageToken;
  do {
    const url = new URL(profiles);
    url.searchParams.set('pageSize', '250');
    url.searchParams.set('fields', 'documents(name,fields),nextPageToken');
    for (const field of ['minor', 'deactivated', 'moderationSuspended']) {
      url.searchParams.append('mask.fieldPaths', field);
    }
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const page = await read(url, {}, 'Firestore');
    if (page.nextPageToken && page.nextPageToken === pageToken) {
      throw new Error('Firestore returned a repeated page');
    }
    pageToken = page.nextPageToken;
    const eligible = [];
    for (const document of page.documents ?? []) {
      const fields = document.fields ?? {};
      if (fields.minor?.booleanValue === false
          && fields.deactivated?.booleanValue !== true
          && fields.moderationSuspended?.booleanValue !== true) {
        const prefix = usersPath + '/';
        if (typeof document.name !== 'string' || !document.name.startsWith(prefix)) {
          throw new Error('Firestore returned an unexpected document');
        }
        const uid = document.name.slice(prefix.length);
        if (!uid || uid.includes('/')) throw new Error('Firestore returned an unexpected document');
        eligible.push(uid);
      }
    }

    for (let start = 0; start < eligible.length; start += 100) {
      const localId = eligible.slice(start, start + 100);
      const result = await read(accounts, {
        method: 'POST',
        body: JSON.stringify({localId}),
      }, 'Firebase Auth');
      const available = new Set(localId);
      for (const user of result.users ?? []) {
        if (user.emailVerified === true && user.disabled !== true && available.delete(user.localId)) {
          count++;
        }
      }
    }
  } while (pageToken);

  if (!Number.isSafeInteger(count)) throw new Error('Invalid registration count');
  return count;
}

module.exports = {countRegisteredAccounts};

if (require.main === module) {
  countRegisteredAccounts(process.env.FIREBASE_COUNTER_TOKEN).then(count => {
    const snapshot = {version: 1, count, generatedAt: new Date().toISOString()};
    writeFileSync(process.argv[2], JSON.stringify(snapshot) + '\n', {mode: 0o600});
    console.log(`Verified accounts: ${count}`);
  }).catch(error => {
    // Only report known HTTP status codes, never a response body or account field.
    const status = /^(Firestore|Firebase Auth) returned HTTP \d{3}$/.test(error.message)
      ? ' ' + error.message
      : '';
    console.error('Could not recount accounts.' + status);
    process.exitCode = 1;
  });
}
