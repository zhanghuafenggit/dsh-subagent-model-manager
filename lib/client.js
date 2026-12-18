window.__ModuleLoader__.load({
  id: 'dsh-subagent-model-manager',
  factory: require => {
    const { createElement: h, useState, useEffect, useSyncExternalStore, useId } = require('react')
    const id = 'subagent-model-manager'
    const ns = 'settings.subagentModelManager'
    const modes = ['native', 'follow', 'inherit', 'fixed']
    const defaults = { mode: 'native', provider: '', model: '', reasoningEffort: 'follow', onUnavailable: 'stop', rules: '[]' }
    // Keep saved rule validation in sync with lib/rules.js. The web loader only supplies React.
    function validRows(rows) {
      const members = new Set()
      return rows.length <= 50 && rows.every(r => {
        if (!['member', 'task'].includes(r?.kind) || !['match', 'provider', 'model', 'reasoningEffort']
          .every(k => typeof r[k] === 'string' && r[k].trim()) || r.match.length > 160) return false
        const match = r.match.trim()
        if (r.kind === 'task') return match.normalize('NFKC').toLowerCase().split(',').some(word => word.trim())
        if (members.has(match)) return false
        members.add(match)
        return true
      })
    }
    function readRules(raw) {
      if (raw === undefined || (typeof raw === 'string' && !raw.trim())) return []
      try {
        const rules = JSON.parse(raw)
        if (Array.isArray(rules) && validRows(rules)) return rules
      } catch { /* Keep an unreadable saved value intact. */ }
      return null
    }
    const tracksStatus = value => value?.mode === 'fixed' ||
      (['follow', 'inherit'].includes(value?.mode) && readRules(value.rules)?.length !== 0)
    const zh = {
      title: '子智能体模型管理', summary: '为本机所有会话的子智能体设置模型和推理强度。',
      mode: '模型策略', native: '使用 DSH 原有设置', nativeHelp: '由 DSH 和委派工具决定模型，本插件不干预。',
      follow: '持续跟随主智能体', followHelp: '主会话切换后，正在运行的子任务从下一步跟随。旧任务在再次启动时跟随。',
      inherit: '仅创建时继承', inheritHelp: '新建时继承直接父任务的模型，之后独立选择。复用旧任务时保留原模型。',
      fixed: '固定模型', fixedHelp: '所有本地子任务使用指定的服务商和模型，主会话不受影响。',
      setup: '先选择服务商和模型，再设置模型不可用时的处理方式，最后点击保存。',
      unavailable: '固定模型或规则指定的模型不可用时', stop: '停止子任务', stopHelp: '提示原因并停止，不切换到其他模型。',
      rules: '模型覆盖规则', addMember: '+ 单个子智能体', addTask: '+ 任务类型', member: '子智能体', task: '任务规则',
      priority: '优先匹配子会话 ID，再从上到下使用第一条命中的任务规则。未命中时使用上方策略。',
      keywords: '任务关键词', hint: '例如 审查,review 或 测试,test',
      matching: '在初始任务短描述、子智能体名称末段或预设名中查找任一关键词，逗号分隔，忽略大小写。正文和后续消息不参与匹配。',
      memberId: '子会话 ID', pick: '选择已有子智能体或手动输入 ID', refreshMembers: '刷新列表',
      offline: '暂时无法读取列表，可手动输入或保留原 ID。', noMembers: '列表为空，可手动输入或保留原 ID。',
      up: '上移', down: '下移', remove: '删除', duplicate: '同一个子会话只能设置一条规则。',
      invalidRules: '无法解析已保存的规则，原值已保留。', limit: '最多 50 条规则', close: '关闭通知',
      resetRules: '重置全部规则', resetHelp: '重置会清空草稿中的全部规则。点击保存后才生效，保存前可放弃修改。',
      resetPending: '已在草稿中重置规则。保存将覆盖原规则，放弃修改可保留原值。',
      unfinished: '有未完成的规则。请切回其他策略补全规则，或放弃修改。',
      failedCall: '本轮失败，未自动重发', stopped: '已停止本次子任务', switched: '已改用主模型', unavailableModel: '不可用',
      fallback: '自动跟随主模型', fallbackHelp: '提示后改用主会话模型。子任务历史可能发往另一服务商，并按该渠道计费。',
      retryPolicy: '已发送且失败的请求不会自动重发。后续派发按保存的策略处理。',
      routeWarning: '当前目录中找不到该模型，请刷新目录或重新选择。',
      effortWarning: '当前模型未列出该推理档位，请改用模型默认值或其他可选档位。',
      policyOnly: '仍可单独修改并保存下方的不可用处理方式。',
      model: '服务商与模型', choose: '请选择模型', effort: '推理强度', followEffort: '跟随来源智能体',
      defaultEffort: '使用模型默认值', effortHint: '不同模型支持的档位不同。跟随切换时，建议使用跟随或模型默认值。',
      notice: '保存后对所有会话生效。跨服务商切换可能将子任务历史发送到新渠道，并按该渠道计费。',
      loading: '正在读取设置…', readOnly: '当前设置为只读。', retry: '刷新目录', fetching: '正在读取模型目录…',
      error: '模型目录读取失败。', empty: '当前没有可选模型。', partial: '部分服务商的模型目录暂时不可用。',
      missing: '目录中未找到', conflict: '设置已在其他位置更新。请放弃修改后重新选择。',
      discard: '放弃修改', save: '保存', saving: '保存中…', saved: '已保存', failed: '保存失败，已保留修改，请重试。'
    }
    const en = {
      title: 'Subagent model manager', summary: 'Choose a model and reasoning effort for subagents.',
      mode: 'Model policy', native: 'DSH settings', nativeHelp: 'Let DSH and the delegation tool choose the model.',
      follow: 'Follow the main agent', followHelp: 'Subsequent calls follow changes to the main agent’s model.',
      inherit: 'Inherit at creation', inheritHelp: 'Keep the immediate parent’s model as it was when the subagent started.',
      fixed: 'Fixed model', fixedHelp: 'Use one provider and model independently of the main agent.',
      setup: 'Select a provider and model, choose what happens if unavailable, then save.',
      unavailable: 'When a fixed or override model is unavailable', stop: 'Stop the subagent', stopHelp: 'Show the reason and stop without switching models.',
      rules: 'Model overrides', addMember: '+ Subagent', addTask: '+ Task type', member: 'Subagent', task: 'Task rule',
      priority: 'An exact session ID takes priority, then the first matching task rule. Other tasks use the policy above.',
      keywords: 'Task keywords', hint: 'e.g. review,audit or test,qa',
      matching: 'Any comma-separated keyword can match the initial short description, final name segment or preset name, ignoring case. Message bodies and follow-ups are excluded.',
      memberId: 'Subagent session ID', pick: 'Choose a subagent or enter an ID', refreshMembers: 'Refresh list',
      offline: 'List unavailable. Enter an ID or keep the existing one.', noMembers: 'No subagents found. Enter an ID or keep the existing one.',
      up: 'Move up', down: 'Move down', remove: 'Remove', duplicate: 'Only one rule per session ID is allowed.',
      invalidRules: 'Could not read saved rules. The original value is preserved.', limit: 'Maximum 50 rules', close: 'Dismiss',
      resetRules: 'Reset all rules', resetHelp: 'Reset clears all rules in the draft. Save to apply or discard to keep the original.',
      resetPending: 'Rules reset in the draft. Save to replace the original rules or discard to keep them.',
      unfinished: 'Incomplete rules. Switch back to another policy to finish them or discard edits.',
      failedCall: 'Request failed without retry', stopped: 'Subagent stopped', switched: 'Switched to', unavailableModel: 'unavailable',
      fallback: 'Follow the main model automatically', fallbackHelp: 'Notify and switch to the main model. History may go to another provider and incur different charges.',
      retryPolicy: 'Failed requests are never resent automatically. Future dispatches use the saved policy.',
      routeWarning: 'Model missing from the current catalog. Refresh or choose another model.',
      effortWarning: 'This model does not list that effort. Choose the default or another available effort.',
      policyOnly: 'You can still change and save the unavailability policy alone.',
      model: 'Provider and model', choose: 'Select a model', effort: 'Reasoning effort', followEffort: 'Follow source agent',
      defaultEffort: 'Model default', effortHint: 'Efforts vary by model. For switching models, follow the source or use the model default.',
      notice: 'After switching providers, future requests may send conversation history to the new provider and incur different charges.',
      loading: 'Loading settings…', readOnly: 'Settings are read-only.', retry: 'Refresh catalog', fetching: 'Loading models…',
      error: 'Could not load models.', empty: 'No models available.', partial: 'Some providers are unavailable.',
      missing: 'Not in catalog', conflict: 'Settings changed elsewhere. Discard your edits and try again.',
      discard: 'Discard', save: 'Save', saving: 'Saving…', saved: 'Saved', failed: 'Save failed. Your edits are still here. Try again.'
    }

    function apply(ctx) {
      const translate = ctx.locale.bind(ns)
      ctx.effect(() => ctx.locale.register(ns, { zh, en }), id + ': locale')
      const form = ctx.configForms.get(id)
      const subscribe = fn => form.subscribe(fn)
      const snapshot = () => form.getSnapshot()
      const load = () => ctx.remote.models.catalog()
      const listeners = new Set()
      const invalidate = () => listeners.forEach(fn => fn())
      ctx.effect(() => ctx.remote.$on('llm/adapters-updated', invalidate), id + ': providers')
      ctx.effect(() => ctx.remote.$on('settings/document-updated', invalidate), id + ': catalog')
      ctx.effect(() => ctx.on('connection/reset', invalidate), id + ': connection')

      let latest = null
      const statusListeners = new Set()
      const label = item => {
        const suffix = item.action === 'follow' ? translate('switched') + ' ' + item.actual :
          translate(item.action === 'failed' ? 'failedCall' : 'stopped')
        return [item.target + ' ' + translate('unavailableModel'), item.reason, suffix].join(' · ')
      }
      ctx.effect(() => {
        let disposed = false, timer, box, previous, busy = false
        const abort = new AbortController()
        const remove = () => { box?.remove(); box = undefined }
        const check = async () => {
          if (disposed || busy || document.hidden) return
          if (!tracksStatus(form.getSnapshot().value)) { remove(); latest = null; previous = undefined; return }
          busy = true
          try {
            const res = await fetch('/_dsh/subagent-model-manager/status', {
              method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
              signal: AbortSignal.any([abort.signal, AbortSignal.timeout(4000)]),
            })
            if (!res.ok || disposed) return
            const { last } = await res.json()
            if (disposed || !tracksStatus(form.getSnapshot().value)) return
            const key = last && last.at + '/' + last.revision
            if (key === previous) return
            previous = key
            latest = last
            for (const listener of statusListeners) listener()
            if (!last || Date.now() - last.at > 60000) return
            remove()
            box = document.createElement('div')
            box.setAttribute('role', 'alert')
            box.style.cssText = 'position:fixed;right:20px;top:58px;z-index:10000;max-width:min(400px,88vw);padding:14px 18px;border-radius:12px;background:var(--dsw-alias-bg-layer-3,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 6px 22px #0003;line-height:1.6;font-size:13px;overflow-wrap:anywhere;border-left:4px solid var(--dsw-alias-state-warn-primary,Mark)'
            const close = document.createElement('button')
            close.textContent = '×'
            close.setAttribute('aria-label',translate('close'))
            close.style.cssText = 'float:right;background:transparent;border:0;color:inherit;font-size:20px;cursor:pointer;margin-left:10px'
            close.onclick = remove
            box.append(close,document.createTextNode(label(last)))
            document.body.append(box)
            clearTimeout(timer)
            timer = setTimeout(remove, 14000)
          } catch { /* Notifications never change routing. */ }
          finally { busy = false }
        }
        const unsub = form.subscribe(check)
        const interval = setInterval(check, 8000)
        document.addEventListener('visibilitychange', check)
        void check()
        return () => {
          disposed = true
          abort.abort()
          unsub()
          clearInterval(interval)
          clearTimeout(timer)
          document.removeEventListener('visibilitychange', check)
          remove()
        }
      }, id + ': status')
      function LiveStatus() {
        const [entry, setEntry] = useState(latest)
        useEffect(() => {
          const receive = () => setEntry(latest)
          statusListeners.add(receive)
          receive()
          return () => statusListeners.delete(receive)
        }, [])
        return entry ? h('div',{className:'catalogWarning',role:'status'},
          h('strong',null,new Date(entry.at).toLocaleTimeString() + ' · ' + label(entry))) : null
      }
      function Editor({ t }) {
        const state = useSyncExternalStore(subscribe, snapshot)
        const name = useId()
        const [draft, setDraft] = useState(null)
        const [result, setResult] = useState('')
        const [catalog, setCatalog] = useState({ groups: [], status: 'fetching' })
        const [generation, refresh] = useState(0)
        const ready = state.status === 'ready'
        const saved = { ...defaults, ...state.value }
        const value = draft?.value ?? saved
        const parsed = draft?.rows ?? readRules(value.rules)
        const rules = parsed ?? []
        const hasMembers = ready && value.mode !== 'native' && rules.some(r => r.kind === 'member')
        const [members, setMembers] = useState([])
        const [memberStatus, setMemberStatus] = useState('')
        const [memberVersion, refreshMembers] = useState(0)
        useEffect(() => {
          if (!hasMembers) return
          const abort = new AbortController()
          setMemberStatus('loading')
          fetch('/_dsh/subagent-model-manager/members', {
            method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5000)])
          }).then(async res => {
            if (!res.ok) throw new Error()
            const data = await res.json()
            if (abort.signal.aborted) return
            if (!Array.isArray(data.members)) throw new Error()
            setMembers(data.members)
            setMemberStatus(data.members.length ? '' : 'noMembers')
          }).catch(() => {
            if (abort.signal.aborted) return
            setMembers([])
            setMemberStatus('offline')
          })
          return () => abort.abort()
        }, [hasMembers, memberVersion])
        useEffect(() => {
          const reload = () => refresh(n => n + 1)
          listeners.add(reload)
          return () => listeners.delete(reload)
        }, [])
        useEffect(() => {
          if (!ready) return
          let stale = false
          setCatalog({ groups: [], status: 'fetching' })
          Promise.resolve().then(load).then(response => {
            if (stale) return
            if (!response.ok) throw new Error()
            const { groups, failures } = response.value
            const available = groups.filter(g => g.models.length)
            setCatalog({ groups: available, status: failures.length ? 'partial' : available.length ? '' : 'empty' })
          }).catch(() => {
            if (!stale) setCatalog({ groups: [], status: 'error' })
          })
          return () => { stale = true }
        }, [ready, generation])
        if (!ready) return t('loading')
        const { mode, onUnavailable } = value
        const fixed = mode === 'fixed'
        const saving = result === 'saving'
        const conflict = draft && draft.revision !== state.revision && !saving
        const disabled = saving || !state.writable || !!conflict
        const changes = Object.keys(defaults).filter(key => value[key] !== saved[key])
        const current = () => {
          const live = snapshot()
          return !disabled && live.status === 'ready' && live.writable && live.revision === state.revision
        }
        const edit = (patch, rows = draft?.rows) => {
          if (!current()) return
          setResult('')
          setDraft({ revision: draft?.revision ?? state.revision, value: { ...value, ...patch }, rows })
        }
        const inspect = (target, pinned) => {
          const { provider, model, reasoningEffort } = target
          const route = provider && model ? JSON.stringify([provider, model]) : ''
          const selected = catalog.groups.find(g => g.id === provider)?.models.find(m => m.id === model)
          const efforts = new Map([['follow', t('followEffort')], ['default', t('defaultEffort')]])
          for (const entry of pinned ? [selected] : catalog.groups.flatMap(g => g.models)) {
            for (const effort of entry?.reasoning?.efforts ?? []) {
              if (!efforts.has(effort.id)) efforts.set(effort.id, effort.name || effort.id)
            }
          }
          const unknown = !efforts.has(reasoningEffort)
          if (unknown) efforts.set(reasoningEffort, reasoningEffort + ' · ' + t('missing'))
          const warning = catalog.status !== 'fetching' && (
            pinned && !selected ? (route ? 'routeWarning' : '') : unknown ? 'effortWarning' : '')
          return { target, pinned, route, selected, efforts, warning, valid: !unknown && (!pinned || !!selected) }
        }
        const base = inspect(value, fixed)
        const overrides = rules.map(r => inspect(r, true))
        const showPolicy = mode !== 'native' && (fixed || rules.length > 0)
        const policyOnly = showPolicy && changes.every(key => key === 'onUnavailable')
        const duplicate = rules.some((r, i) => r.kind === 'member' && r.match.trim() &&
          rules.some((other, j) => j < i && other.kind === 'member' && other.match.trim() === r.match.trim()))
        const validRules = parsed && validRows(rules) && overrides.every(row => row.valid)
        const resetting = draft?.rows && !readRules(saved.rules)
        const resetOnly = resetting && !rules.length && changes.length === 1 && changes[0] === 'rules'
        const canSave = !disabled && changes.length && modes.includes(mode) &&
          (resetOnly || policyOnly || ((mode === 'native' || base.valid) &&
            ((mode === 'native' && !changes.includes('rules')) || validRules)))
        async function save() {
          if (!canSave || !current()) return
          setResult('saving')
          try {
            const ops = changes.map(key => ({ op: 'set', path: [key], value: value[key] }))
            if (await form.mutate(ops, draft.revision)) {
              setDraft(null)
              setResult('saved')
              return
            }
          } catch { /* Keep edits on transport errors. */ }
          setResult('failed')
        }

        const option = (key, label) => h('option', { key, value: key }, label)
        const button = (label, onClick, blocked, primary = false) => h('button', {
          type: 'button', onClick, disabled: blocked, className: primary ? 'primary' : ''
        }, t(label))
        function modelFields({ target, pinned, route, selected, efforts, warning }, update) {
          const { provider, model, reasoningEffort } = target
          return h('div', { className: 'models' },
            pinned && h('label', null, t('model'),
              h('select', { disabled, value: route, onChange: e => {
                const [provider, model] = JSON.parse(e.target.value)
                update({ provider, model, reasoningEffort: 'default' })
              } },
              h('option', { disabled: true, value: '' }, t('choose')),
              route && !selected && option(route, provider + ' / ' + model + ' · ' + t('missing')),
              catalog.groups.map(g => h('optgroup', { key: g.id, label: g.name === g.id ? g.id : g.name + ' · ' + g.id },
                g.models.map(m => option(JSON.stringify([g.id, m.id]), g.id + ' / ' + (m.name && m.name !== m.id ? m.name + ' · ' : '') + m.id)))))),
            h('label', null, t('effort'),
              h('select', { disabled: disabled || (pinned && !selected), value: reasoningEffort,
                onChange: e => update({ reasoningEffort: e.target.value }) },
              [...efforts].map(([key, label]) => option(key, label))),
              !pinned && h('small', null, t('effortHint'))),
            warning && h('div', { className: 'catalogWarning', role: 'alert' },
              h('strong', null, t(warning)), policyOnly && h('small', null, t('policyOnly'))))
        }
        const replaceRules = next => edit({ rules: JSON.stringify(next) }, next)
        const add = kind => replaceRules([...rules, { kind, match: '', provider: '', model: '', reasoningEffort: 'default' }])
        function group(kind) {
          const rows = overrides.filter(row => row.target.kind === kind)
          const member = kind === 'member'
          return rows.map((row, pos) => {
            const i = rules.indexOf(row.target)
            const update = patch => replaceRules(rules.map((r, j) => i === j ? { ...r, ...patch } : r))
            const move = offset => {
              const j = rules.indexOf(rows[pos + offset].target)
              const next = rules.slice()
              next[i] = rules[j]
              next[j] = rules[i]
              replaceRules(next)
            }
            const match = row.target.match
            return h('div', { key: i, className: 'rule' },
              h('div', { className: 'row' },
                h('strong', null, t(kind) + ' ' + (pos + 1)),
                !member && button('up', () => move(-1), disabled || !pos),
                !member && button('down', () => move(1), disabled || pos === rows.length - 1),
                button('remove', () => replaceRules(rules.filter((_, j) => i !== j)), disabled)),
              member && members.length > 0 && h('select', {
                disabled, 'aria-label': t('pick'), value: members.some(m => m.id === match) ? match : '',
                onChange: e => update({ match: e.target.value })
              }, option('', t('pick')), members.map(m => option(m.id, [m.name, m.id, m.rootId, m.status].filter(Boolean).join(' · ')))),
              h('label', null, t(member ? 'memberId' : 'keywords'),
                h('input', { type: 'text', disabled, value: match, maxLength: 160, autoComplete: 'off',
                  placeholder: t(member ? 'memberId' : 'hint'), onChange: e => update({ match: e.target.value }) })),
              modelFields(row, update))
          })
        }
        const full = disabled || !parsed || rules.length >= 50
        return h('div', { className: 'dsh-smm' },
          tracksStatus(saved) && h(LiveStatus),
          h('fieldset', { disabled },
            h('legend', null, t('mode')),
            modes.map(key => h('label', { key, className: mode === key ? 'active' : '' },
              h('input', { type: 'radio', name, value: key, checked: mode === key,
                onChange: () => edit({ mode: key, reasoningEffort: key === 'fixed' ? 'default' : 'follow' }) }),
              h('span', null, h('strong', null, t(key)), h('small', null, t(key + 'Help')))))),
          fixed && !base.route && saved.mode !== 'fixed' && h('small', { className: 'notice' }, t('setup')),
          mode === 'native' && changes.includes('rules') && !validRules && h('small', { role: 'alert' }, t('unfinished')),
          mode !== 'native' && modelFields(base, edit),
          mode !== 'native' && h('div', { className: 'row' },
            h('small', { role: 'status' }, catalog.status && t(catalog.status)),
            button('retry', invalidate, catalog.status === 'fetching' || saving)),
          !parsed && h('div', { className: 'catalogWarning', role: 'alert' },
            h('strong', null, t('invalidRules')), h('small', null, t('resetHelp')),
            button('resetRules', () => replaceRules([]), disabled)),
          resetting && h('small', { role: 'status' }, t('resetPending')),
          mode !== 'native' && h('section', { className: 'rules' },
            h('div', { className: 'row' }, h('strong', null, t('rules') + ' · ' + rules.length),
              button('addMember', () => add('member'), full), button('addTask', () => add('task'), full)),
            rules.length >= 50 && h('small', null, t('limit')),
            rules.length > 0 && h('small', null, t('priority')),
            rules.some(r => r.kind === 'task') && h('small', null, t('matching')),
            hasMembers && h('div', { className: 'row' },
              h('small', { role: 'status' }, t(memberStatus || 'pick')),
              button('refreshMembers', () => refreshMembers(n => n + 1), saving || memberStatus === 'loading')),
            duplicate && h('small', { role: 'alert' }, t('duplicate')),
            group('member'), group('task')),
          showPolicy && h('fieldset', { disabled },
            h('legend', null, t('unavailable')),
            ['stop', 'follow'].map(key => {
              const label = key === 'stop' ? 'stop' : 'fallback'
              return h('label', { key, className: onUnavailable === key ? 'active' : '' },
                h('input', { type: 'radio', name: name + '-unavailable', value: key, checked: onUnavailable === key,
                  onChange: () => edit({ onUnavailable: key }) }),
                h('span', null, h('strong', null, t(label)), h('small', null, t(label + 'Help'))))
            })),
          showPolicy && h('small', null, t('retryPolicy')),
          (mode !== 'native' || saved.mode !== 'native') && h('small', { className: 'notice' }, t('notice')),
          h('div', { className: 'row foot' },
            h('small', { role: 'status' }, conflict ? t('conflict') : !state.writable ? t('readOnly') :
              result && !saving ? t(result) : ''),
            draft && button('discard', () => { setDraft(null); setResult('') }, saving),
            button(saving ? 'saving' : 'save', save, !canSave, true)))
      }
      function Card({ view, t }) {
        return view === 'summary' ? t('summary') : h(Editor, { t })
      }
      ctx.effect(() => ctx.configForms.whileServed([id], () => ctx.slots.inject('plugins.item',
        () => ctx.slots.register({ name: 'plugins.item', id, order: 11, label: () => translate('title'), locale: ns }, Card))),
      id + ': page')
      // The installed package details and the built-in settings list use distinct slots.
      ctx.effect(() => ctx.configForms.whileServed([id], () => ctx.slots.inject('plugins.bundle.config',
        () => ctx.slots.register({
          name: 'plugins.bundle.config', key: 'dsh-subagent-model-manager', locale: ns,
        }, Card))), id + ': package settings')
    }
    return { apply, inject: ['slots', 'locale', 'remote', 'remote.models', 'configForms'] }
  },
  meta: () => ({ stylesheets: { 'manager.css': { text: () => `
    .dsh-smm{--accent:var(--dsw-alias-state-business-primary,Highlight);--line:var(--dsw-alias-border-l3,ButtonBorder);--surface:var(--dsw-alias-bg-layer-3,Canvas);--warn:var(--dsw-alias-state-warn-primary,Mark);color-scheme:light dark;font-family:var(--dsw-font-family,inherit);display:grid;grid-template-columns:minmax(0,1fr);gap:16px;padding:16px;border-radius:var(--dsw-radius-md,12px);background:var(--dsw-alias-bg-layer-2,Canvas);color:var(--dsw-alias-label-primary,CanvasText);font-size:inherit;line-height:1.55}
    body[data-ds-dark-theme] .dsh-smm{color-scheme:dark}
    body:not([data-ds-dark-theme]) .dsh-smm{color-scheme:light}
    .dsh-smm :is(select,button,input):focus-visible{outline:2px solid var(--accent);outline-offset:3px}
    .dsh-smm fieldset label{background:var(--surface)}
    .dsh-smm fieldset:disabled label{cursor:default}
    .dsh-smm fieldset{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(270px,46%)),1fr));border:0;gap:10px;padding:0;margin:0;min-width:0}
    .dsh-smm legend{padding:0 0 10px;font-weight:600}
    .dsh-smm fieldset label{display:flex;align-items:flex-start;gap:10px;padding:14px;border:1px solid var(--line);border-radius:12px;cursor:pointer}
    .dsh-smm fieldset label.active{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--surface))}
    .dsh-smm input{accent-color:var(--accent);margin:4px 0 0}
    .dsh-smm small{display:block;color:var(--dsw-alias-label-secondary);font-size:13px;font-weight:400}
    .dsh-smm strong+small{margin-top:4px}
    .dsh-smm :is(.rules,.rule,.models){display:grid;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0}
    .dsh-smm .rules .row strong{margin-inline-end:auto}
    .dsh-smm .rules button{padding:5px 10px;font-size:13px}
    .dsh-smm .rule{padding:12px;border:1px solid var(--line);border-radius:10px}
    .dsh-smm .rule .models{grid-template-columns:repeat(auto-fit,minmax(min(100%,max(190px,46%)),1fr))}
    .dsh-smm .models .catalogWarning{grid-column:1/-1}
    .dsh-smm .rule input{box-sizing:border-box;min-width:0;width:100%;margin:0;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:inherit;font:inherit;padding:7px 12px}
    .dsh-smm :is(.rule,.models)>label{display:grid;gap:6px;min-width:0;font-weight:500}
    .dsh-smm button,.dsh-smm select{border:1px solid var(--line);border-radius:var(--dsw-radius-md,8px);background:var(--surface);color:inherit;font:inherit;padding:7px 12px;cursor:pointer}
    .dsh-smm select{width:100%;min-width:0;text-overflow:ellipsis}
    .dsh-smm option,.dsh-smm optgroup{background:Canvas;color:CanvasText}
    /* Chromium's customizable select retains keyboard handling and top-layer positioning. */
    .dsh-smm select{padding-inline:12px;min-height:36px}
    @supports (appearance:base-select) and selector(select::picker(select)){
      .dsh-smm select,.dsh-smm select::picker(select){appearance:base-select}
      .dsh-smm select{justify-content:space-between;align-items:center;gap:12px;white-space:nowrap;overflow:hidden}
      .dsh-smm select::picker-icon{content:"";flex:none;width:7px;height:7px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-2px) rotate(45deg);margin-inline:auto 4px;opacity:.8}
      .dsh-smm select:open::picker-icon{transform:translateY(2px) rotate(225deg)}
      .dsh-smm select:open,.dsh-smm select:focus-visible{outline:0;border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 22%,transparent)}
      .dsh-smm select::picker(select){
        box-sizing:border-box;width:anchor-size(width);max-width:calc(100vw - 24px);max-height:min(340px,60vh);
        margin-block:5px;padding:5px;overflow:auto;overscroll-behavior:contain;
        background:linear-gradient(var(--dsw-alias-bg-layer-1,Canvas),var(--dsw-alias-bg-layer-1,Canvas)),Canvas;
        color:var(--dsw-alias-label-primary,CanvasText);font:inherit;border:1px solid var(--line);
        border-radius:var(--dsw-radius-md,10px);box-shadow:0 8px 28px #0003;scrollbar-width:thin;
      }
      .dsh-smm select optgroup,.dsh-smm select option{background:transparent;color:inherit;font:inherit;padding:0}
      .dsh-smm select optgroup::before,.dsh-smm select optgroup::after{color:var(--dsw-alias-label-secondary)}
      .dsh-smm select optgroup{font-size:.9em;font-weight:600;padding:6px 0 2px}
      .dsh-smm select optgroup+optgroup{margin-top:4px;border-top:1px solid var(--line)}
      .dsh-smm select option{box-sizing:border-box;display:flex;align-items:center;min-height:34px;gap:10px;padding:7px 11px;border-radius:6px;white-space:normal;overflow-wrap:anywhere;font-size:14px;font-weight:400;line-height:1.4;cursor:pointer}
      .dsh-smm select option::checkmark{content:"";order:1;margin-inline-start:auto;flex:none;width:5px;height:10px;transform:rotate(45deg) translateY(-2px);border:solid currentColor;border-width:0 2px 2px 0}
      .dsh-smm select option:checked{background:color-mix(in srgb,var(--accent) 19%,transparent);font-weight:600}
      .dsh-smm select option:hover:enabled{background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--accent) 12%,transparent))}
      .dsh-smm select option:focus-visible{outline:1px solid var(--accent);outline-offset:-1px}
      .dsh-smm select option:disabled{color:var(--dsw-alias-label-secondary,GrayText);cursor:default}
    }
    .dsh-smm .row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .dsh-smm .row small{flex:1 1 120px}
    .dsh-smm .notice{border-radius:8px;background:color-mix(in srgb,var(--accent) 8%,transparent);padding:10px 12px}
    .dsh-smm .catalogWarning{border-inline-start:3px solid var(--warn);border-radius:6px;background:color-mix(in srgb,var(--warn) 13%,transparent);padding:10px 12px}
    .dsh-smm .foot{border-top:1px solid var(--line);padding-top:14px}
    .dsh-smm button.primary{background:var(--dsw-alias-label-primary,ButtonText);color:Canvas;border-color:transparent;padding-inline:22px}
    .dsh-smm button:disabled,.dsh-smm select:disabled{opacity:.55;cursor:default}
    .dsh-smm button:hover:enabled,.dsh-smm fieldset:enabled label:hover{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
  ` } } })
})
