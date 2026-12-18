import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
function editor(rules, mode = 'follow') {
  const state = { status: 'ready', writable: true, revision: 7, value: { mode, rules } }
  const writes = [], hooks = [], requests = []
  let cursor, card, plugin
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useSyncExternalStore: (_, read) => read(),
    useState(initial) {
      const i = cursor++
      if (!(i in hooks)) hooks[i] = initial
      return [hooks[i], value => { hooks[i] = value }]
    },
    useEffect() {}, useId: () => 'editor'
  }
  runInNewContext(source, {
    window: { __ModuleLoader__: { load: entry => { plugin = entry.factory(() => react) } } },
    AbortController, AbortSignal, setInterval() {}, document: { addEventListener() {} },
    fetch: async url => { requests.push(url); return { ok: false } }
  })
  plugin.apply({
    locale: { bind: () => key => key, register() {} },
    effect: fn => fn(), on() {}, remote: { $on() {} },
    slots: { inject: (_, fn) => fn(), register: (_, component) => { card = component } },
    configForms: {
      whileServed: (_, fn) => fn(),
      get: () => ({ getSnapshot: () => ({ ...state }), subscribe() {},
        mutate: (ops, revision) => { writes.push([JSON.parse(JSON.stringify(ops)), revision]); return true } })
    }
  })
  const component = card({ t: key => key })
  function nodes() {
    cursor = 0
    const visit = node => node?.children ? [node, ...node.children.flat(Infinity).flatMap(visit)] : []
    return visit(component.type(component.props))
  }
  const button = key => nodes().find(n => n.type === 'button' && n.children[0] === key)?.props
  return { state, writes, requests, button, nodes }
}
const row = { kind: 'member', match: 'A', provider: 'p', model: 'm', reasoningEffort: 'default' }
test('reject invalid saved rules and track routing notices in follow and inherit', () => {
  for (const raw of ['{', 'null', '{}', '[null]', JSON.stringify([row, { ...row, match: ' A ' }]),
    JSON.stringify(Array(51).fill({ ...row, kind: 'task' })),
    ...[{ match: ' ' }, { match: 'a'.repeat(161) }, { kind: 'task', match: '，, ' },
      { provider: '' }, { model: 1 }, { reasoningEffort: ' ' }, { kind: 'unknown' }]
      .map(patch => JSON.stringify([{ ...row, ...patch }]))]) {
    for (const mode of ['follow', 'inherit']) {
      const ui = editor(raw, mode)
      assert.equal(ui.button('resetRules').disabled, false)
      assert.equal(ui.button('addTask').disabled, true)
      assert.deepEqual(ui.requests, ['/_dsh/subagent-model-manager/status'])
    }
  }
})
test('blank rules are empty and unfinished rows remain editable', () => {
  for (const raw of ['', '  \t\n', '[]', undefined]) {
    const ui = editor(raw)
    assert.equal(ui.button('resetRules'), undefined)
    assert.deepEqual(ui.requests, [])
    ui.button('addTask').onClick()
    ui.nodes().find(n => n.props?.type === 'text').props.onChange({ target: { value: 'review' } })
    assert.ok(ui.nodes().some(n => n.props?.value === 'review'))
    assert.equal(ui.button('resetRules'), undefined)
    assert.equal(ui.button('save').disabled, true)
  }
  assert.equal(editor(JSON.stringify([row])).button('resetRules'), undefined)
})
test('reset is reversible and saves only rules even without a catalog', async () => {
  for (const mode of ['native', 'follow', 'inherit', 'fixed']) {
    const ui = editor('{', mode)
    ui.button('resetRules').onClick()
    assert.equal(ui.button('resetRules'), undefined)
    ui.button('discard').onClick()
    assert.deepEqual(ui.writes, [])
    ui.button('resetRules').onClick()
    assert.equal(ui.button('save').disabled, false)
    await ui.button('save').onClick()
    assert.deepEqual(ui.writes, [[[ { op: 'set', path: ['rules'], value: '[]' } ], 7]])
  }
})
test('read-only and outdated controls cannot reset or commit', async () => {
  for (const patch of [{ writable: false }, { revision: 8 }]) {
    const ui = editor('{')
    const reset = ui.button('resetRules')
    Object.assign(ui.state, patch)
    reset.onClick()
    assert.equal(ui.button('discard'), undefined)
    if (!ui.state.writable) assert.equal(ui.button('resetRules').disabled, true)
    const draft = editor('{')
    draft.button('resetRules').onClick()
    const save = draft.button('save')
    Object.assign(draft.state, patch)
    await save.onClick()
    assert.equal(draft.button('save').disabled, true)
    assert.deepEqual(draft.writes, [])
  }
})
