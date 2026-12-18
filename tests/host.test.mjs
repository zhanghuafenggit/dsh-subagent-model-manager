import assert from 'node:assert/strict'
import test from 'node:test'
import { apply, Config } from '../lib/index.js'
import { createHealth } from '../lib/health.js'

const base = { provider: 'one', model: 'main', reasoningEffort: 'low' }
const next = { provider: 'two', model: 'new', reasoningEffort: 'high' }
const old = { provider: 'old', model: 'old' }

function fixture(raw, llm = { async isModelInCatalog() { return true }, async resolveCallConfig(route) { return route } }) {
  const logs = []
  const listeners = {}
  const live = new Map()
  const owners = new Map()
  const config = Config(raw)
  function emit(name, ...args) { return listeners[name]?.(...args) }
  function add(id, selection, parentSession, origin = parentSession ? 'subagent' : undefined) {
    const session = { header: { id, origin, parentSession }, isOwnSeq: seq => seq === 1 }
    const writes = []
    const agent = { id, session, writes, model: {
      current: () => selection,
      select(data) {
        writes.push(data)
        selection = data
        emit('session/event', session, { type: 'model/selection', data })
      },
    } }
    live.set(id, agent)
    if (origin !== 'subagent') owners.set(agent, agent)
    return agent
  }
  const root = add('root', base)
  const ns = 'subagent-model-manager'
  apply({
    llm,
    logger: { warn(message) { logs.push(message) } },
    fiber: { entry: { options: { id: ns } } },
    inject() {},
    effect(setup) { setup() },
    on(name, callback) { listeners[name] = callback },
    agents: { get: id => live.get(id), list: () => [...live.values()] },
    sessionProjections: { getProjections: session => ({ values: { subagent: { seq: 1, label: session.label } } }) },
    subagents: { namesOf: agent => ({self:agent.id}), rootOf(agent) {
      if (!owners.has(agent)) throw Object.assign(new Error('not resident'), { code: 'UNAUTHORIZED' })
      return owners.get(agent)
    } },
  }, config)
  function start(agent, source = 'startup', owner = root) {
    const creation = emit('agent/created', { agent, source })
    if (config.mode.get() === 'fixed' || config.rules.get() !== '[]') return creation.then(() => publish(agent, owner))
    publish(agent, owner)
  }
  function publish(agent, owner) {
    owners.set(agent, owner)
    emit('subagent/start', { id: agent.id, local: true })
    emit('agent/status', { agent, status: 'running' })
  }
  function save(values) {
    Object.assign(config, Config(values))
    emit('settings/document-updated', ns)
  }
  function step(agent, next = () => 'allowed') {
    return emit('agent/pre-step', { agent, modelSelection: agent.model.current(), turn: 1 }, next)
  }
  return { add, root, start, save, emit, logs, step }
}

test('maintenance resume leaves the manual choice intact until actual local activation', async () => {
  const { add, root, start, emit, save } = fixture({ mode: 'follow' })
  const child = add('child', old, root.id)
  emit('agent/created', { agent: child, source: 'resume' })
  child.model.select(base)
  emit('subagent/start', { id: child.id, local: false })
  root.model.select(next)
  save({ mode: 'fixed', ...next })
  assert.deepEqual(child.writes, [base])
  await start(child, 'resume')
  assert.deepEqual(child.writes, [base, next])
})

test('running manual choice is corrected after publication without reentrant writes', async () => {
  const { add, root, start } = fixture({ mode: 'follow' })
  const child = add('child', base, root.id)
  start(child)
  child.status = 'running'
  child.model.select(old)
  assert.deepEqual(child.writes, [old])
  await Promise.resolve()
  assert.deepEqual(child.writes, [old, base])
})

test('native is inert, including on resume and root changes', () => {
  const { add, root, start } = fixture({})
  const child = add('child', old, root.id)
  start(child, 'resume')
  root.model.select(next)
  assert.deepEqual(child.writes, [])
})

test('follow isolates trees and leaves side conversations and the captured step alone', () => {
  const { add, root, start } = fixture({ mode: 'follow' })
  const child = add('child', old, root.id)
  const nested = add('nested', old, 'absent')
  const side = add('side', old, root.id, 'side')
  const other = add('other', base)
  const separate = add('separate', old, other.id)
  start(child)
  start(nested, 'resume')
  start(side, 'startup', side)
  start(separate, 'startup', other)
  const captured = child.model.current()
  root.model.select(next)
  assert.deepEqual(captured, base)
  assert.deepEqual(child.writes, [base, next])
  assert.deepEqual(nested.writes, [base, next])
  assert.deepEqual(separate.writes, [base])
  assert.deepEqual(side.writes, [])
  assert.deepEqual(root.writes, [next])
})

test('inherit copies the direct parent only at creation', () => {
  const { add, root, start } = fixture({ mode: 'inherit' })
  const parent = add('parent', next, root.id)
  start(parent, 'resume')
  const child = add('child', old, parent.id)
  start(child)
  root.model.select(old)
  parent.model.select(base)
  assert.deepEqual(child.writes, [next])
  assert.deepEqual(parent.writes, [base])
})

test('fixed keeps its provider and model, updates effort, and honors live settings', async () => {
  const fixed = { provider: 'custom', model: 'fixed' }
  const { add, root, start, save, emit } = fixture({ mode: 'fixed', ...fixed })
  const child = add('child', old, root.id)
  await start(child, 'resume')
  root.model.select(next)
  save({ mode: 'fixed', ...fixed, reasoningEffort: 'default' })
  save({ mode: 'follow', reasoningEffort: 'medium' })
  assert.deepEqual(child.writes, [
    { ...fixed, reasoningEffort: 'low' }, { ...fixed, reasoningEffort: 'high' },
    fixed, { ...next, reasoningEffort: 'medium' },
  ])
  child.model.select(old)
  emit('agent/status', { agent: child, status: 'running' })
  assert.deepEqual(child.model.current(), { ...next, reasoningEffort: 'medium' })
  save({ mode: 'native' })
  root.model.select(base)
  assert.deepEqual(child.model.current(), { ...next, reasoningEffort: 'medium' })
})

const fixedPolicy = { mode: 'fixed', provider: 'custom', model: 'fixed', reasoningEffort: 'medium' }

const memberRoute = { provider: 'one', model: 'child-model', reasoningEffort: 'high' }
const memberRules = (overrides = {}) => JSON.stringify([{ kind: 'member', match: 'child', ...memberRoute, ...overrides }])

test('invalid routing configuration cannot redirect requests even with fallback enabled', async () => {
  const { root, add, start, step, save } = fixture({ mode: 'follow', rules: '{', onUnavailable: 'follow' })
  const child = add('child', old, root.id)
  await start(child)
  await assert.rejects(step(child, () => assert.fail()), /规则损坏/)
  save({ ...fixedPolicy, provider: '', onUnavailable: 'follow' })
  await assert.rejects(step(child, () => assert.fail()), /未设置完整/)
  assert.deepEqual(child.writes, [])
})

test('task routing reads presets and re-evaluates labels on local publication and before dispatch', async () => {
  const rules = JSON.stringify([{ kind: 'task', match: 'review', ...memberRoute }])
  const { root, add, start, step, emit } = fixture({ mode: 'follow', rules }, {
    async isModelInCatalog() { return false },
  })
  const preset = add('preset', old, root.id)
  preset.session.header.agentPreset = 'review'
  await start(preset)
  assert.deepEqual(preset.model.current(), memberRoute)
  const child = add('child', old, root.id)
  await start(child)
  assert.deepEqual(child.model.current(), base)
  child.session.label = 'review'
  emit('subagent/start', { id: child.id, local: true })
  assert.deepEqual(child.model.current(), memberRoute)
  const late = add('late', old, root.id)
  await start(late)
  late.session.label = 'review'
  await assert.rejects(step(late, () => assert.fail()), /找不到/)
  assert.deepEqual(late.model.current(), memberRoute)
})

test('a member override survives reuse, tracks rule edits and returns to the global mode on removal', async () => {
  const { root, add, start, step, save, emit } = fixture({ mode: 'follow', rules: memberRules() })
  const child = add('child', old, root.id)
  const sibling = add('sibling', old, root.id)
  await start(child)
  await start(sibling)
  root.model.select(next)
  assert.deepEqual(child.writes, [memberRoute])
  assert.deepEqual(sibling.writes, [base, next])
  assert.equal(await step(child), 'allowed')
  child.model.select(old)
  emit('subagent/start', { id: child.id, local: true })
  assert.deepEqual(child.model.current(), memberRoute)
  save({ ...fixedPolicy, rules: memberRules({ reasoningEffort: 'default' }) })
  assert.deepEqual(child.model.current(), { provider: 'one', model: 'child-model' })
  assert.equal(sibling.model.current().model, 'fixed')
  save(fixedPolicy)
  assert.deepEqual(child.model.current(), sibling.model.current())
  save({ mode: 'follow', rules: memberRules({ reasoningEffort: 'follow' }) })
  root.model.select(base)
  assert.deepEqual(child.model.current(), { ...memberRoute, reasoningEffort: 'low' })
  save({ mode: 'follow' })
  assert.deepEqual(child.model.current(), base)
  assert.equal(await step(child), 'allowed')
})

test('native ignores rules, inherit enforces only matched routes even on cold resume', async () => {
  const rules = memberRules({ reasoningEffort: 'follow' })
  const { root, add, start, step, save, emit } = fixture({ mode: 'native', rules })
  const child = add('child', old, 'absent')
  await start(child)
  assert.deepEqual(child.writes, [])
  assert.equal(await step(child), 'allowed')
  emit('agent/created', { agent: child, source: 'resume' })
  save({ mode: 'inherit', rules })
  assert.deepEqual(child.writes, [])
  await start(child, 'resume')
  assert.deepEqual(child.model.current(), { ...memberRoute, reasoningEffort: 'low' })
  const sibling = add('sibling', old, root.id)
  await start(sibling)
  root.model.select(next)
  assert.deepEqual(child.model.current(), memberRoute)
  assert.deepEqual(sibling.writes, [base])
  assert.equal(await step(child), 'allowed')
})

test('a failed member route stops or falls back on reuse without blocking an unmatched child', async () => {
  const config = { mode: 'follow', rules: memberRules() }
  const { root, add, start, step, save, emit, logs } = fixture(config)
  const child = add('child', old, root.id)
  const sibling = add('sibling', old, root.id)
  await start(child)
  await start(sibling)
  await step(child)
  emit('session/event', child.session, { type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: { code: 'QUOTA' } } } })
  assert.match(logs[0], /\[failed\]/)
  await assert.rejects(step(child, () => assert.fail()), /额度/)
  assert.equal(await step(sibling), 'allowed')
  save({ ...config, onUnavailable: 'follow' })
  await start(child, 'resume')
  assert.deepEqual(child.model.current(), base)
  assert.equal(await step(child), 'allowed')
  assert.match(logs.at(-1), /\[follow\]/)
  save({ ...config, rules: memberRules({ model: 'replacement' }) })
  assert.equal(child.model.current().model, 'replacement')
  assert.equal(await step(child), 'allowed')
})

test('removing a rule during a pending check prevents dispatch with the stale choice', async () => {
  const pending = Promise.withResolvers()
  const { root, add, start, step, save } = fixture({ mode: 'follow' }, {
    isModelInCatalog: () => pending.promise,
  })
  const child = add('child', old, root.id)
  await start(child)
  save({ mode: 'follow', rules: memberRules() })
  const stale = step(child, () => assert.fail())
  save({ mode: 'follow' })
  pending.resolve(false)
  await assert.rejects(stale, /变更/)
  assert.deepEqual(child.model.current(), base)
  assert.equal(await step(child), 'allowed')
})

test('missing catalog model stops before dispatch, including cold restore, without touching main', async () => {
  let queries = 0
  const { root, add, start, step, logs } = fixture(fixedPolicy, {
    async isModelInCatalog() { queries++; return false },
  })
  const a = add('a', old, root.id)
  const b = add('b', old, 'missing')
  await Promise.all([start(a), start(b, 'resume')])
  await assert.rejects(step(a, () => assert.fail()), /找不到/)
  await assert.rejects(step(b, () => assert.fail()), /找不到/)
  assert.equal(await step(root), 'allowed')
  assert.equal(queries, 1)
  assert.match(logs[0], /\[stop\]/)
  assert.deepEqual(root.writes, [])
})

test('invalid effort falls back to root and root effort, never to a stored choice', async () => {
  const { root, add, start, step, logs } = fixture({ ...fixedPolicy, onUnavailable: 'follow' }, {
    async isModelInCatalog() { return true },
    async resolveCallConfig() { throw Object.assign(new Error('secret'), { code: 'UNSUPPORTED_REASONING_EFFORT' }) },
  })
  const child = add('child', old, 'absent')
  await start(child, 'resume')
  assert.deepEqual(child.model.current(), base)
  root.model.select(next)
  assert.deepEqual(child.model.current(), next)
  assert.equal(await step(child), 'allowed')
  assert.match(logs[0], /\[follow\]/)
  assert.doesNotMatch(logs[0], /secret/)
})

test('a fixed-model quota error affects later scheduling only, not main or unrelated sessions', async () => {
  const { root, add, start, step, emit, logs, save } = fixture({ ...fixedPolicy, onUnavailable: 'follow' })
  const a = add('a', old, root.id)
  const b = add('b', old, root.id)
  const failure = { type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: { code: 'QUOTA' } } } }
  emit('session/event', root.session, failure)
  await start(a)
  let calls = 0
  await step(a, () => calls++)
  emit('session/event', a.session, failure)
  assert.equal(calls, 1)
  assert.equal(a.model.current().model, 'fixed')
  assert.match(logs[0], /\[failed\]/)
  await start(b)
  assert.deepEqual(b.model.current(), base)
  save({ ...fixedPolicy, model: 'other' })
  assert.equal(b.model.current().model, 'other')
  assert.equal(await step(b), 'allowed')
})

test('metadata probes time out and shared probes do not overwrite newer auth errors', async () => {
  const hung = createHealth({ isModelInCatalog: () => new Promise(() => {}) }, 5)
  assert.match(await hung.check(base), /超时/)
  const health = createHealth({ async isModelInCatalog() { return true }, async resolveCallConfig() {} })
  const check = health.check(base)
  health.fail(base, 'AUTH')
  assert.match(await check, /鉴权/)
  assert.equal(health.fail(next, 'CONTEXT_WINDOW_EXCEEDED'), undefined)
})

test('a late failure cannot override a newly selected model or dispatch the captured stale step', async () => {
  const pending = Promise.withResolvers()
  const { root, add, start, step, save } = fixture({ mode: 'native' }, {
    isModelInCatalog: (_, model) => model === 'fixed' ? pending.promise : Promise.resolve(true),
    async resolveCallConfig(route) { return route },
  })
  const child = add('child', old, root.id)
  await start(child)
  save({ ...fixedPolicy, onUnavailable: 'follow' })
  const stale = step(child, () => assert.fail())
  save({ ...fixedPolicy, model: 'other' })
  pending.resolve(false)
  await assert.rejects(stale, /变更/)
  assert.equal(child.model.current().model, 'other')
  assert.equal(await step(child), 'allowed')
})

test('a cold child without a resident parent follows the current root even with inherited effort', async () => {
  const { root, add, start, step } = fixture({ ...fixedPolicy, onUnavailable: 'follow', reasoningEffort: 'follow' }, {
    async isModelInCatalog() { return false },
  })
  const child = add('child', old, 'gone')
  await start(child, 'resume')
  assert.deepEqual(child.model.current(), root.model.current())
  assert.equal(await step(child), 'allowed')
})

test('a failed fallback is quarantined by its actual model and a different root route still works', async () => {
  const {root,add,start,step,emit,logs}=fixture({...fixedPolicy,onUnavailable:'follow'})
  const fail = agent => emit('session/event',agent.session,{type:'turn/end',data:{turn:1,reason:{kind:'error',error:{code:'QUOTA'}}}})
  const a=add('a',old,root.id)
  await start(a)
  assert.equal(await step(a),'allowed')
  fail(a)
  const b=add('b',old,root.id)
  await start(b)
  assert.deepEqual(b.model.current(),base)
  assert.equal(await step(b),'allowed')
  fail(b)
  assert.match(logs.at(-1),/failed.*one\/main/)
  const c=add('c',old,root.id)
  await start(c)
  await assert.rejects(step(c,()=>assert.fail()),/额度/)
  root.model.select(next)
  assert.deepEqual(c.model.current(),next)
  assert.equal(await step(c),'allowed')
})

test('task identity failure cannot dispatch via the default or fallback, and recovery re-evaluates the task', async () => {
  const rules = JSON.stringify([{kind:'task', match:'review', ...memberRoute}])
  const {root,add,start,step,emit}=fixture({...fixedPolicy,rules,onUnavailable:'follow'})
  const child=add('child',old,root.id)
  Object.defineProperty(child.session,'label',{configurable:true,get(){throw Error('projection unavailable')}})
  await start(child)
  await assert.rejects(step(child,()=>assert.fail()),/无法核实/)
  assert.deepEqual(child.writes,[])
  Object.defineProperty(child.session,'label',{value:'review'})
  emit('subagent/start',{id:child.id,local:true})
  assert.deepEqual(child.model.current(),memberRoute)
  assert.equal(await step(child),'allowed')
})
