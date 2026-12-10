'use strict';

const {readFileSync} = require('node:fs');
const repository = 'enznetworkio-code/Whatspoppin';
const branch = 'signup-count';
const root = `https://api.github.com/repos/${repository}`;
const file = root + '/contents/signup-count.json';
const heartbeatMs = 24 * 60 * 60 * 1000;

function validate(data) {
  return data != null
    && Object.keys(data).sort().join(',') === 'count,generatedAt,version'
    && data.version === 1
    && Number.isSafeInteger(data.count)
    && data.count >= 0
    && typeof data.generatedAt === 'string'
    && Number.isFinite(Date.parse(data.generatedAt));
}

async function publishCount(data, environment, request = fetch) {
  const {GITHUB_REPOSITORY, GITHUB_REF, GITHUB_SHA, GITHUB_EVENT_NAME, GITHUB_TOKEN} = environment;
  if (!validate(data)
      || GITHUB_REPOSITORY !== repository
      || GITHUB_REF !== 'refs/heads/main'
      || !/^[0-9a-f]{40}$/.test(GITHUB_SHA ?? '')
      || !['schedule', 'workflow_dispatch'].includes(GITHUB_EVENT_NAME)
      || !GITHUB_TOKEN) {
    throw new Error('Invalid workflow context');
  }

  const headers = {
    Authorization: 'Bearer ' + GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
  function github(url, method = 'GET', body) {
    return request(url, {
      method,
      headers,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  }

  const branchResponse = await github(root + '/git/ref/heads/' + branch);
  if (branchResponse.status === 404) {
    const created = await github(root + '/git/refs', 'POST', {
      ref: 'refs/heads/' + branch,
      sha: GITHUB_SHA,
    });
    if (!created.ok) throw new Error(`Could not create count branch (HTTP ${created.status})`);
  } else if (!branchResponse.ok) {
    throw new Error(`Could not check count branch (HTTP ${branchResponse.status})`);
  }

  const response = await github(file + '?ref=' + branch);
  if (!response.ok && response.status !== 404) {
    throw new Error(`Could not read public count (HTTP ${response.status})`);
  }
  const current = response.ok ? await response.json() : null;
  if (current) {
    let previous;
    try {
      previous = JSON.parse(Buffer.from(current.content, 'base64').toString('utf8'));
    } catch {
      // A fresh verified snapshot will replace an unreadable public file.
    }
    if (validate(previous)) {
      const elapsed = Date.parse(data.generatedAt) - Date.parse(previous.generatedAt);
      if (elapsed <= 0) return false;
      if (data.count === previous.count && elapsed < heartbeatMs && GITHUB_EVENT_NAME === 'schedule') {
        return false;
      }
    }
  }

  const payload = {
    message: 'Refresh public signup count',
    branch,
    content: Buffer.from(JSON.stringify(data) + '\n').toString('base64'),
  };
  if (current) payload.sha = current.sha;
  const update = await github(file, 'PUT', payload);
  if (!update.ok) throw new Error(`Could not publish public count (HTTP ${update.status})`);
  return true;
}

module.exports = {publishCount, validate};

if (require.main === module) {
  Promise.resolve().then(() => {
    const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
    return publishCount(data, process.env);
  }).then(published => {
    console.log(published ? 'Published verified count' : 'Published count is current');
  }).catch(error => {
    const status = error.message.match(/\(HTTP \d{3}\)$/)?.[0] ?? '';
    console.error(('Count publication failed. ' + status).trim());
    process.exitCode = 1;
  });
}
