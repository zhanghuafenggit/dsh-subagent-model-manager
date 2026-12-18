import test from 'node:test'
import assert from 'node:assert/strict'
import { listMembers, resolveRule } from '../lib/rules.js'
import { createReporter } from '../lib/report.js'

const root = {session: {header: {id: 'root'}}}
const child = {status: 'running', session: {header: {origin: 'subagent', id: 'a'}, isOwnSeq: n => n === 7}}
const catalog = [
  {mode:'external', id:'remote'},
  {mode:'one-shot', id:'done'},
  {mode:'continuable', id:'a'},
  {mode:'continuable', id:'parked', label:'测试', prompt:'never expose'},
]
function context(seq = 7) {
  return {
    agents: {list: () => [root, child]},
    subagents: {rootOf: () => root, namesOf: () => ({self: 'parent/dev'})},
    sessionProjections: {getProjections: session => ({values: session === child.session
      ? {subagent:{label:'REVIEW 测试', seq}}
      : {subagentCatalog:catalog}})},
  }
}
const rule = (match, model, kind = 'task') => ({match, kind, provider:'p', model, reasoningEffort:'default'})

test('member wins over ordered tasks, full-width commas work, no match on parent name', () => {
  const review = rule('审查，review', 'r')
  const qa = rule('测试', 't')
  const pin = rule('a','p','member')
  const match = rows => resolveRule(child, JSON.stringify(rows), context())?.model
  assert.equal(match([review,qa,pin]),'p')
  assert.equal(match([review,qa]),'r')
  assert.equal(match([qa,review]),'t')
  assert.equal(match([rule('parent','x')]),undefined)
  assert.equal(match([rule('deV','x')]),'x')
  assert.equal(match([rule('A','x','member')]),undefined)
  assert.match(resolveRule(child,JSON.stringify([qa]),context(2)).blocked,/无法核实/)
  assert.equal(resolveRule(root,JSON.stringify([qa]),context()),undefined)
})

test('bad and ambiguous stored rules cannot select an arbitrary provider', () => {
  const pin = rule('a','p','member')
  for (const raw of ['{','{}',JSON.stringify([pin,pin]),JSON.stringify([rule('，,','x')]),JSON.stringify(Array(51).fill(rule('a','m')))]) {
    assert.equal(resolveRule(child,raw,context()).provider,'')
  }
})

test('authenticated member endpoint lists resident and parked local children once, never prompts', async () => {
  const ctx = context()
  assert.deepEqual(listMembers(ctx),[
    {id:'a',rootId:'root',status:'running',name:'REVIEW 测试'},
    {id:'parked',rootId:'root',status:'idle',name:'测试'},
  ])
  let route
  ctx.inject = (_,fn) => fn({effect:cb=>cb(),webServer:{register(o){if(o.path.endsWith('/members'))route=o}}})
  createReporter(ctx)
  assert.equal(route.auth, 'required')
  assert.equal((await route.resource({method:'POST'})).status,405)
  const r = await route.resource({method:'GET'})
  assert.equal(r.headers.get('cache-control'),'no-store')
  assert.deepEqual((await r.json()).members,listMembers(ctx))
})

test('empty legacy rules are inert and a missing name cannot change channels', () => {
  assert.equal(resolveRule(child,'   ',context()),undefined)
  const ctx=context()
  ctx.subagents.namesOf=()=>{throw Error('unavailable')}
  assert.match(resolveRule(child, JSON.stringify([rule('dev','model')]),ctx).blocked,/无法核实/)
  assert.equal(resolveRule(child, JSON.stringify([rule('a','member','member')]),ctx).model,'member')
})
