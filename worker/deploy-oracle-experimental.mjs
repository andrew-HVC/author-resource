import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const WORKER = 'oracle-api-experimental';
const BRANCH = 'refs/heads/oracle-strategic-0.1';
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID ?? '';
const TOKEN = process.env.CLOUDFLARE_API_TOKEN ?? '';
const COMMIT = process.env.GITHUB_SHA ?? '';
if (process.env.GITHUB_REF !== BRANCH || !/^[0-9a-f]{40}$/.test(COMMIT))
  throw Error('Unexpected deployment source');
if (!/^[0-9a-f]{32}$/i.test(ACCOUNT) || !TOKEN)
  throw Error('Missing deployment environment credentials');

const base = 'https://api.cloudflare.com/client/v4/accounts/' + ACCOUNT + '/workers';
const versions = '/workers/' + WORKER + '/versions/latest';
const deployments = '/scripts/' + WORKER + '/deployments';
async function api(path, method = 'GET', body) {
  const res = await fetch(base + path, {
    method, headers: { Authorization: 'Bearer ' + TOKEN,
      ...(body ? { 'Content-Type': 'application/merge-patch+json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(30000), redirect: 'error'
  });
  const data = await res.json();
  if (!res.ok || data.success !== true || !data.result)
    throw Error('Cloudflare API failure: HTTP ' + res.status + '; codes ' +
      (data.errors ?? []).map(e => Number(e.code)).join(','));
  return data.result;
}

function active(result) {
  const v = result.deployments?.[0]?.versions;
  if (!Array.isArray(v) || v.length !== 1 || v[0].percentage !== 100 ||
      typeof v[0].version_id !== 'string')
    throw Error('Expected one active version with 100% traffic; deployment aborted');
  return v[0].version_id;
}

const source = await readFile('worker/oracle-worker.js');
const current = await api(versions + '?include=modules,sourcemaps');
const prior = active(await api(deployments));
if (current.id !== prior) throw Error('Latest version is not the active version; inspect before deployment');
if (!Array.isArray(current.modules) || current.modules.length !== 1 ||
    current.modules[0].name !== current.main_module ||
    !['application/javascript+module', 'text/javascript+module'].includes(current.modules[0].content_type))
  throw Error('Unexpected module configuration; refusing to overwrite');
const bindings = current.bindings;
if (!Array.isArray(bindings) ||
    !bindings.some(b => b.name === 'ORACLE_V03_CONFIG' && b.type === 'r2_bucket') ||
    !bindings.some(b => b.name === 'OPENAI_API_KEY' && b.type === 'secret_text') ||
    !bindings.some(b => b.name === 'ORACLE_TEST_TOKEN' && b.type === 'secret_text') ||
    bindings.some(b => b.name === 'DB'))
  throw Error('Unexpected Oracle bindings; refusing to deploy');

console.log('Previous version:', prior);
const payload = {
  modules: [{ name: current.main_module, content_type: current.modules[0].content_type,
    content_base64: source.toString('base64') }],
  annotations: { 'workers/message': 'Oracle GitHub ' + COMMIT }
};
// Do not send any bindings, runtime flags, routes or secret values.
const next = await api(versions + '?deploy=true', 'PATCH', payload);
if (typeof next.id !== 'string' || next.id === prior)
  throw Error('Unexpected version returned; inspect Worker');
console.log('New version:', next.id);
for (let i = 0; i < 10; i++) {
  if (active(await api(deployments)) === next.id) {
    console.log('Deployment verified: 100% traffic');
    const health = await fetch('https://oracle-api-experimental.andrewdonenko.workers.dev/', {
      signal: AbortSignal.timeout(10000), redirect: 'error'
    });
    if (!health.ok || !(await health.text()).includes('ORACLE experimental API 0.3 is online'))
      throw Error('Deployment active but public health check failed; investigate or roll back to ' + prior);
    console.log('Public health check passed');
    process.exit(0);
  }
  await sleep(3000);
}
throw Error('New version not confirmed; inspect Worker; previous version ' + prior);
