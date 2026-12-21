import z from '@deepseek-ai/schemastery'
import { createHealth } from './health.js'
import { createReporter } from './report.js'
import { resolveRule } from './rules.js'

export const inject = ['agents', 'subagents', 'sessions', 'sessionProjections', 'llm']
export const Config = z.object({
  mode: z.string().default('native').volatile(),
  provider: z.string().default('').volatile(),
  model: z.string().default('').volatile(),
  reasoningEffort: z.string().default('follow').volatile(),
  onUnavailable: z.string().default('stop').volatile(),
  rules: z.string().default('[]').volatile(),
})

function isChild(agent) {
  return agent?.session.header.origin === 'subagent'
}

function select(child, route, effort) {
  if (!route?.provider || !route.model) return
  const { provider, model } = route
  const current = child.model.current()
  if (current?.provider === provider && current.model === model && current.reasoningEffort === effort) return
  child.model.select({ provider, model, ...(effort ? { reasoningEffort: effort } : {}) })
}

export function apply(ctx, config) {
  const health = createHealth(ctx.llm)
  const report = createReporter(ctx)
  const calls = new WeakMap()
  const label = route => route ? route.provider + '/' + route.model : ''
  const same = (a, b) => a?.provider === b?.provider && a?.model === b?.model && a?.reasoningEffort === b?.reasoningEffort
  function fixedOptions(agent) {
    const mode = config.mode.get()
    if (!isChild(agent) || !['follow', 'inherit', 'fixed'].includes(mode)) return
    const rule = resolveRule(agent, config.rules.get(), ctx)
    if (rule) return rule
    if (mode === 'fixed') return {
      provider: config.provider.get().trim(), model: config.model.get().trim(),
      reasoningEffort: config.reasoningEffort.get().trim(),
    }
  }

  function fixed(options, inherited) {
    const { provider, model, reasoningEffort: option } = options
    const effort = option === 'follow' ? inherited?.reasoningEffort : option === 'default' ? undefined : option
    return {
      provider, model,
      ...(effort ? { reasoningEffort: effort } : {}),
    }
  }

  function policy(options, inherited) {
    const target = fixed(options, inherited)
    const reason = health.reason(target)
    const fallback = reason && target.provider && target.model && config.onUnavailable.get() === 'follow' &&
      inherited?.provider && inherited?.model && !same(inherited, target) && !health.reason(inherited)
    return { target, reason, chosen: fallback ? inherited : target, fallback: Boolean(fallback) }
  }
  const awaitingStart = new WeakSet()
  const writing = new WeakSet()
  function owner(member) {
    try {
      return ctx.subagents.rootOf(member)
    } catch (error) {
      if (error.code !== 'UNAUTHORIZED') throw error
      return undefined
    }
  }
  let active = true
  ctx.effect(() => () => { active = false })
  ctx.inject(['settings'], scope => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
  })

  function update(child, sourceType, changedRoot, selection) {
    const mode = config.mode.get()
    if (!isChild(child) || awaitingStart.has(child)) return
    const options = fixedOptions(child)
    if (options?.blocked) return
    if (!options && mode !== 'follow' && !(sourceType === 'startup' && mode === 'inherit')) return
    const effort = config.reasoningEffort.get().trim()
    // Ownership is published only at subagent/start. During agent/created
    // use the direct parent, or defer a cold descendant until it is resident.
    const member = sourceType ? ctx.agents.get(child.session.header.parentSession) : child
    if (!member) return
    const source = !options && mode === 'inherit' ? member : owner(member)
    if (!source || (changedRoot && source.session !== changedRoot)) return
    const inherited = selection ?? source?.model.current()
    const plan = options && policy(options, inherited)
    const route = plan ? plan.chosen : inherited
    // Settings and root changes are synchronous events. Warm the new choice
    // now, so an unavailable route can fall back before the next capture.
    if (plan && !plan.reason && !sourceType) {
      void health.check(plan.target).then(reason => {
        if (!reason || !active || ctx.agents.get(child.id) !== child) return
        const latest = fixedOptions(child)
        const current = owner(child)
        if (latest && current && same(fixed(latest, current.model.current()), plan.target)) update(child)
      }).catch(() => ctx.logger.warn('Subagent model availability check failed'))
    }
    const selectedEffort = effort === 'follow' ? inherited?.reasoningEffort : effort === 'default' ? undefined : effort
    writing.add(child)
    try {
      select(child, route, plan ? route.reasoningEffort : selectedEffort)
    } finally {
      writing.delete(child)
    }
  }

  function refresh(root, selection) {
    if (config.mode.get() === 'native') return
    for (const agent of ctx.agents.list()) {
      if (isChild(agent)) update(agent, undefined, root, selection)
    }
  }

  ctx.on('agent/created', async ({ agent, source, signal }) => {
    // A maintenance-only resume saves a manual choice and closes without
    // emitting subagent/start. Don't append anything during that operation.
    if (isChild(agent) && source === 'resume') awaitingStart.add(agent)
    const options = fixedOptions(agent)
    if (options && !options.blocked) {
      const parent = ctx.agents.get(agent.session.header.parentSession)
      const root = parent && owner(parent)
      await health.check(fixed(options, root?.model.current()))
      if (!active || signal?.aborted || ctx.agents.get(agent.id) !== agent) return
    }
    update(agent, source)
  })
  ctx.on('subagent/start', ({ local, id }) => {
    if (!local) return
    const agent = ctx.agents.get(id)
    awaitingStart.delete(agent)
    update(agent)
  })
  ctx.on('agent/status', ({ agent, status }) => {
    if (status === 'running') {
      awaitingStart.delete(agent)
      update(agent)
    }
  })
  ctx.on('agent/pre-step', async ({ agent, modelSelection, signal, turn }, next) => {
    if (!isChild(agent)) return next()
    calls.delete(agent.session)
    const options = fixedOptions(agent)
    if (!options) return next()
    const stopBlocked = plan => {
      if (!plan?.blocked) return
      report({ action: 'stop', reason: plan.blocked, target: '', actual: '' })
      throw new Error('子智能体未发送请求。' + plan.blocked)
    }
    stopBlocked(options)
    const root = owner(agent)
    if (!root) throw new Error('无法确认子智能体所属的主会话，已停止请求')
    const initial = fixed(options, root.model.current())
    await health.check(initial)
    signal?.throwIfAborted()
    const latest = fixedOptions(agent)
    stopBlocked(latest)
    if (!active || !latest) {
      if (!same(modelSelection, agent.model.current())) throw new Error('模型策略已变更，请继续子任务以使用新模型')
      return next()
    }
    const { target, reason, chosen, fallback } = policy(latest, root.model.current())
    if (!same(target, initial) || !same(chosen, modelSelection) || (reason && !fallback)) {
      update(agent)
      const message = reason && !fallback ? reason :
        fallback ? reason + '，请继续子任务以使用主模型' : '模型选择已变更，请继续子任务以使用新模型'
      report({ action: 'stop', reason: message, target: label(target), actual: '' })
      throw new Error('子智能体未发送请求。' + message)
    }
    if (fallback) {
      report({ action: 'follow', reason, target: label(target), actual: label(chosen) })
    }
    calls.set(agent.session, { turn, target, actual: chosen, agent })
    return next()
  }, { prepend: true })
  // pre-step already holds an immutable selection. Publish the new pending
  // selection when the root changes, without touching any in-flight request.
  ctx.on('session/event', (session, event) => {
    if (event.type === 'turn/end') {
      const call = calls.get(session)
      calls.delete(session)
      const { turn, reason } = event.data
      if (!call || call.turn !== turn || reason.kind !== 'error') return
      const { target, actual, agent } = call
      const options = fixedOptions(agent)
      if (!options || target.provider !== options.provider || target.model !== options.model) return
      const failure = health.fail(actual, reason.error.code)
      if (failure) report({ action: 'failed', reason: failure, target: label(target), actual: label(actual) })
      return
    }
    if (event.type !== 'model/selection' || config.mode.get() === 'native') return
    if (session.header.origin !== 'subagent') {
      refresh(session, event.data)
      return
    }
    // A manual selection during a running turn can precede another tool
    // step. The store disallows reentrant writes to the same session.
    const agent = ctx.agents.get(session.header.id)
    if (agent?.session !== session || agent.status !== 'running' || writing.has(agent)) return
    queueMicrotask(() => {
      try {
        if (active && ctx.agents.get(agent.id) === agent && agent.status === 'running') update(agent)
      } catch {
        ctx.logger.warn('Subagent model update failed')
      }
    })
  })
  ctx.on('settings/document-updated', ns => {
    if (ns === ctx.fiber.entry?.options.id) refresh()
  })
  refresh()
}
