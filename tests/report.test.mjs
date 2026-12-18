import test from 'node:test'
import assert from 'node:assert/strict'
import { createReporter } from '../lib/report.js'

test('status is authenticated, read-only, sanitized and coalesced', async () => {
  let route
  const logs = []
  const report = createReporter({
    inject: (_, fn) => fn({effect: cb => cb(), webServer: {register: r => {route = r}}}),
    logger: {warn: msg => logs.push(msg)}
  })
  assert.equal(route.auth, 'required')
  assert.equal((await route.resource({method:'POST'})).status, 405)
  const get = async () => {
    const response = await route.resource({method:'GET'})
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return (await response.json()).last
  }
  assert.equal(await get(), null)
  const event = {action:'follow', target:'a/m', actual:'b/m', reason:'no\nquota', prompt:'private'}
  report(event)
  report(event)
  const last = await get()
  assert.equal(last.reason,'no quota')
  assert.equal(last.actual,'b/m')
  assert.equal(last.prompt,undefined)
  assert.equal(logs.length,1)
  assert.ok(!logs[0].includes('private'))
})
