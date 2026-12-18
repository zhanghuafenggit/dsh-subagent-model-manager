import { listMembers } from './rules.js'

// One transient, authenticated status per DSH host. Never log prompts, keys or raw adapter errors.
export function createReporter(ctx) {
  let last = null
  let revision = 0
  const clean = v => typeof v === 'string' ? v.replace(/[\x00-\x1f]/g, ' ').slice(0, 180) : ''
  ctx.inject(['webServer'], scope => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/_dsh/subagent-model-manager/members',
      auth: 'required',
      resource: async request => {
        if (request.method !== 'GET') return new Response(null, { status: 405 })
        return Response.json({ members: listMembers(ctx) }, {
          headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
        })
      },
    }))
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/_dsh/subagent-model-manager/status',
      auth: 'required',
      resource: async request => {
        if (request.method !== 'GET') return new Response(null, { status: 405 })
        return Response.json({ last: last && Date.now() - last.at < 300000 ? last : null },
          { headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
      },
    }))
  })
  return event => {
    const {action} = event
    if (!['failed', 'follow', 'stop'].includes(action)) return
    const item = {action, target: clean(event.target), actual: clean(event.actual), reason: clean(event.reason)}
    const at = Date.now()
    if (last && at - last.at < 15000 && Object.keys(item).every(k => last[k] === item[k])) return
    last = { ...item, at, revision: ++revision }
    ctx.logger?.warn?.('[subagent-model-manager] '+item.target+' '+item.reason+' ['+action+'] '+item.actual)
  }
}
