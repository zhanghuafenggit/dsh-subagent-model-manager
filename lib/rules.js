// Only use DSH's local, structured delegation metadata. In particular, a
// fork's replayed parent descriptor is not the child's own task label.
const text = value => typeof value === 'string' ? value.trim() : ''
const fold = value => text(value).normalize('NFKC').toLowerCase()
const safeLabel = value => text(value).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 160)

function projection(ctx, session, key) {
  try {
    return ctx?.sessionProjections?.getProjections(session, [key])?.values?.[key]
  } catch {
    // Missing projection during teardown or older session migration.
    return undefined
  }
}

function metadata(agent, ctx, strict = false) {
  const {session} = agent
  const desc = projection(ctx, session, 'subagent')
  let owned = false
  try { owned = !!desc && session.isOwnSeq?.(desc.seq) } catch { /* fail closed below */ }
  if (strict && !owned) return null
  let name = ''
  try {
    const self = ctx?.subagents?.namesOf?.(agent)?.self
    if (strict && !text(self)) return null
    if (self && self !== session.header.id) name = self.split('/').at(-1)
  } catch {
    // New children don't have an address until subagent/start.
    if (strict) return null
  }
  return { name, label: owned ? text(desc.label) : '', preset: text(session.header.agentPreset) }
}

function parse(raw) {
  if (raw === undefined || (typeof raw === 'string' && !raw.trim()) || raw === '[]') return []
  let rows
  try { rows = JSON.parse(raw) } catch { return null }
  if (!Array.isArray(rows) || rows.length > 50) return null
  const members = new Set()
  for (const row of rows) {
    if (!row || !['task', 'member'].includes(row.kind) || !text(row.match) || row.match.length > 160 ||
      !text(row.provider) || !text(row.model) || !text(row.reasoningEffort)) return null
    if (row.kind === 'member') {
      if (members.has(text(row.match))) return null
      members.add(text(row.match))
    } else {
      row.words = fold(row.match).split(',').map(text).filter(Boolean)
      if (!row.words.length) return null
    }
  }
  return rows
}

export function resolveRule(agent, raw, ctx) {
  if (agent?.session?.header?.origin !== 'subagent') return
  const rows = parse(raw)
  // A corrupt rule set must not silently send data via a different provider.
  if (!rows) return { provider: '', model: '', reasoningEffort: 'default', blocked: '模型规则损坏，请在设置中重置规则并保存' }
  if (!rows.length) return
  let row = rows.find(r => r.kind === 'member' && text(r.match) === agent.session.header.id)
  if (!row && rows.some(r => r.kind === 'task')) {
    const info = metadata(agent, ctx, true)
    if (!info) return {provider: '', model: '', reasoningEffort: 'default', blocked: '无法核实子任务信息，已暂停请求，请稍后继续子任务'}
    const fields = Object.values(info).map(fold).filter(Boolean)
    row = rows.find(r => r.kind === 'task' && r.words.some(w => fields.some(field => field.includes(w))))
  }
  if (row) return {provider: text(row.provider), model: text(row.model), reasoningEffort: text(row.reasoningEffort)}
}

export function listMembers(ctx) {
  const agents = ctx.agents.list()
  const members = new Map()
  const rootIds = new Map()
  for (const agent of agents) {
    const {id, origin} = agent.session.header
    if (origin !== 'subagent') {
      rootIds.set(id, id)
      continue
    }
    let root
    try { root = ctx.subagents.rootOf(agent) } catch { continue }
    if (!root || root === agent) continue
    const rootId = root.session.header.id
    rootIds.set(id, rootId)
    const {name, label, preset} = metadata(agent, ctx)
    members.set(id, {id, name: safeLabel(label || name || preset || id), rootId, status: agent.status || 'idle'})
  }
  // Include parked children of loaded sessions without opening their histories.
  for (const agent of agents) {
    const rootId = rootIds.get(agent.session.header.id)
    if (!rootId) continue
    const catalog = projection(ctx, agent.session, 'subagentCatalog')
    if (!Array.isArray(catalog)) continue
    for (const row of catalog) {
      if (row.mode !== 'continuable' || !row.id || members.has(row.id)) continue
      members.set(row.id, {id: row.id, name: safeLabel(row.label || row.name || row.id), rootId, status: 'idle'})
    }
  }
  return [...members.values()]
}
