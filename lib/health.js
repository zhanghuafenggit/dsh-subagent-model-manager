const failures = {
  AUTH: '模型鉴权失败',
  ACCOUNT_SIGN_IN_REQUIRED: '模型账号需要登录',
  ACCOUNT_TOKEN_INVALID: '模型账号凭据已失效',
  MISSING_CREDENTIAL: '缺少模型凭据',
  INVALID_CREDENTIAL: '模型凭据无效',
  ACCOUNT_QUOTA: '账号额度不足',
  QUOTA: '模型额度不足',
  RATE_LIMIT: '模型请求受到限流',
  SERVER: '模型服务异常',
  TIMEOUT: '模型请求超时',
  TRANSPORT: '模型服务连接失败',
  NO_ADAPTER: '模型渠道未注册',
  UNKNOWN_MODEL: '模型不存在',
  MODEL_UNSUPPORTED: '渠道不支持该模型',
  UNSUPPORTED_REASONING_EFFORT: '模型不支持所选思考强度',
}

export function failureReason(code) {
  return Object.hasOwn(failures, code) ? failures[code] : undefined
}

const routeKey = route => JSON.stringify([route.provider, route.model])
const key = route => JSON.stringify([route.provider, route.model, route.reasoningEffort])

// Only catalog and option metadata are queried. No completion or probe message.
export function createHealth(llm, timeout = 5000) {
  const entries = new Map()
  const pending = new Map()

  function remember(id, reason) {
    const now = Date.now()
    for (const [k, value] of entries) if (value.until <= now) entries.delete(k)
    entries.set(id, { reason, until: now + (reason ? 60000 : 30000) })
  }

  function lookup(route) {
    for (const id of [routeKey(route), key(route)]) {
      const value = entries.get(id)
      if (value?.until > Date.now()) return value
    }
  }

  async function probe(route, signal) {
    if (!route.provider || !route.model) return '未设置完整的固定模型渠道和模型名'
    if (!await llm.isModelInCatalog(route.provider, route.model)) {
      const reason = '当前渠道的模型列表中找不到该模型'
      if (!signal.aborted && !lookup(route)) remember(routeKey(route), reason)
      return reason
    }
    signal.throwIfAborted()
    await llm.resolveCallConfig(route, signal)
  }

  function check(route) {
    const cached = lookup(route)
    if (cached) return Promise.resolve(cached.reason)
    const id = key(route)
    if (pending.has(id)) return pending.get(id)
    const controller = new AbortController()
    let timer
    const limit = new Promise(resolve => {
      timer = setTimeout(() => {
        resolve('固定模型检查超时')
        controller.abort()
      }, timeout)
    })
    const task = Promise.race([probe(route, controller.signal), limit])
      .catch(error => failureReason(error?.failure?.code ?? error?.code) ?? '无法验证固定模型及思考强度')
      .then(reason => {
        if (!lookup(route)) remember(id, reason)
        return lookup(route)?.reason
      })
      .finally(() => {
        clearTimeout(timer)
        pending.delete(id)
      })
    pending.set(id, task)
    return task
  }

  return {
    check,
    reason: route => lookup(route)?.reason,
    fail(route, code) {
      const reason = failureReason(code)
      if (reason) remember(code === 'UNSUPPORTED_REASONING_EFFORT' ? key(route) : routeKey(route), reason)
      return reason
    },
  }
}
