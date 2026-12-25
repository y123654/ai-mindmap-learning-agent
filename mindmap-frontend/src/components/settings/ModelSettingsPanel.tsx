import { useEffect, useRef, useState, type FormEvent } from 'react'
import { deleteModelSettings, getModelSettings, saveModelSettings, testModelConnection, type ModelSettings, type ModelSettingsInput } from '../../api/modelSettings'

const EMPTY_FORM: ModelSettingsInput = { displayName: '', protocol: 'OPENAI_COMPATIBLE', baseUrl: '', model: '', apiKey: '', enabled: true, inputPrice: null, outputPrice: null, version: 0 }
const errorText = (reason: unknown) => reason instanceof Error ? reason.message : '操作失败，请稍后重试'

export function ModelSettingsPanel() {
  const [settings, setSettings] = useState<ModelSettings | null>(null)
  const [form, setForm] = useState<ModelSettingsInput>(EMPTY_FORM)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<'save' | 'test' | 'delete' | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const mounted = useRef(true)
  const locked = useRef(false)

  function apply(value: ModelSettings) {
    setSettings(value)
    setForm({ displayName: value.displayName, protocol: value.protocol, baseUrl: value.baseUrl, model: value.model, apiKey: '', enabled: value.configured ? value.enabled : true, inputPrice: value.inputPrice, outputPrice: value.outputPrice, version: value.version })
  }
  async function load() {
    setLoading(true); setError('')
    try { const value = await getModelSettings(); if (mounted.current) apply(value) }
    catch (reason) { if (mounted.current) setError(errorText(reason)) }
    finally { if (mounted.current) setLoading(false) }
  }
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false } }, [])
  function patch<K extends keyof ModelSettingsInput>(key: K, value: ModelSettingsInput[K]) {
    setForm(current => ({ ...current, [key]: value })); setNotice(''); setError('')
  }
  const addressChanged = !!settings?.configured && form.baseUrl.trim().replace(/\/+$/, '') !== settings.baseUrl.replace(/\/+$/, '')
  const needsKey = !settings?.configured || addressChanged
  async function execute(action: 'save' | 'test') {
    if (locked.current) return
    if (needsKey && !form.apiKey?.trim()) { setError(addressChanged ? 'API 地址已改变，请重新填写此服务的 API Key。' : '请填写 API Key。'); return }
    locked.current = true; setBusy(action); setError(''); setNotice('')
    const payload = { ...form, displayName: form.displayName.trim(), baseUrl: form.baseUrl.trim(), model: form.model.trim(), apiKey: form.apiKey?.trim() || undefined }
    try {
      if (action === 'save') {
        const value = await saveModelSettings(payload)
        if (mounted.current) { apply(value); setNotice(value.enabled ? '设置已保存，后续助手、导图归纳和出题将使用此模型。' : '设置已保存，当前使用系统默认模型。') }
      } else {
        const result = await testModelConnection(payload)
        if (mounted.current) { if (result.success) setNotice(`${result.message} 耗时 ${result.elapsedMs} ms。`); else setError(result.message) }
      }
    } catch (reason) { if (mounted.current) setError(errorText(reason)) }
    finally { locked.current = false; if (mounted.current) setBusy(null) }
  }
  async function remove() {
    if (!settings || locked.current) return
    locked.current = true; setBusy('delete'); setError(''); setNotice('')
    try { await deleteModelSettings(settings.version); const value = await getModelSettings(); if (mounted.current) { apply(value); setNotice('个人配置已移除，后续调用使用系统默认模型。已有用量记录保留。') } }
    catch (reason) { if (mounted.current) setError(errorText(reason)) }
    finally { locked.current = false; if (mounted.current) setBusy(null) }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('data-action')
    void execute(action === 'test' ? 'test' : 'save')
  }
  if (loading) return <div className="settings-state" role="status">正在读取模型设置…</div>
  if (!settings) return <div className="settings-state" role="alert"><p>{error}</p><button onClick={() => void load()}>重新加载</button></div>
  return (
    <div className="model-settings-layout">
      <form className="model-config-card" onSubmit={submit}>
        <div className="model-section-heading"><div><span className="section-kicker">CHAT MODEL</span><h3>个人聊天模型</h3></div><span className="model-state-badge">{settings.configured && settings.enabled ? '个人模型已启用' : '使用系统默认'}</span></div>
        <p className="model-section-description">连接自己的模型服务，应用到知识助手、导图归纳、题目生成及会话摘要。</p>
        {!settings.encryptionReady && <p className="settings-feedback is-error" role="alert">后端尚未启用密钥加密存储，请配置 MODEL_SETTINGS_ENCRYPTION_KEY。你仍可测试连接，配置完成后才能保存。</p>}
        <fieldset disabled={busy !== null} className="model-fields">
          <label className="model-field"><span>服务名称</span><input required maxLength={80} placeholder="例如：我的 DeepSeek" value={form.displayName} onChange={e => patch('displayName', e.target.value)} /></label>
          <label className="model-field"><span>接口协议</span><select value={form.protocol} onChange={() => {}}><option value="OPENAI_COMPATIBLE">OpenAI 兼容 · Chat Completions</option></select></label>
          <label className="model-field full-width"><span>API 地址</span><input aria-label="API 地址" type="url" required maxLength={512} placeholder="https://api.deepseek.com/v1" value={form.baseUrl} onChange={e => patch('baseUrl', e.target.value)} /><small>填写 API 根地址，可包含 /v1 或服务商指定的路径；不要填写密钥或查询参数。</small></label>
          <label className="model-field full-width"><span>模型名称</span><input required maxLength={128} placeholder="例如：deepseek-chat 或 gpt-4o-mini" value={form.model} onChange={e => patch('model', e.target.value)} /></label>
          <label className="model-field full-width"><span>API Key {settings.configured && <em className="saved-key">已保存 {settings.maskedApiKey}</em>}</span><input name="model-api-key" type="password" autoComplete="new-password" required={needsKey} maxLength={4096} placeholder={needsKey ? '输入此服务的 API Key' : '留空保留已保存的密钥，输入新值可替换'} value={form.apiKey ?? ''} onChange={e => patch('apiKey', e.target.value)} /><small>{addressChanged ? '地址已更改，为避免将原密钥发送到新服务，请重新填写。' : '密钥加密保存在后端；保存后不会返回真实值，也不会写入浏览器本地存储。'}</small></label>
          <div className="model-price-title full-width"><strong>用量费用估算</strong><span>选填 · 人民币 / 百万 Token</span></div>
          <label className="model-field"><span>输入单价（元 / 百万 Token）</span><input type="number" min="0" max="1000000" step="0.000001" placeholder="未填写则不估算" value={form.inputPrice ?? ''} onChange={e => patch('inputPrice', e.target.value === '' ? null : Number(e.target.value))} /></label>
          <label className="model-field"><span>输出单价（元 / 百万 Token）</span><input type="number" min="0" max="1000000" step="0.000001" placeholder="未填写则不估算" value={form.outputPrice ?? ''} onChange={e => patch('outputPrice', e.target.value === '' ? null : Number(e.target.value))} /></label>
          <label className="model-enable full-width"><input type="checkbox" checked={form.enabled} onChange={e => patch('enabled', e.target.checked)} /><span><strong>启用个人模型</strong><small>关闭后，新请求使用系统默认模型；正在进行的请求不受影响。</small></span></label>
        </fieldset>
        {error && <p className="settings-feedback is-error" role="alert">{error}</p>}
        {notice && <p className="settings-feedback" role="status">{notice}</p>}
        <div className="model-form-actions"><button type="submit" data-action="test" disabled={busy !== null}>{busy === 'test' ? '正在测试…' : '测试连接'}</button><button type="submit" data-action="save" className="primary" disabled={busy !== null || !settings.encryptionReady}>{busy === 'save' ? '正在保存…' : '保存设置'}</button></div>
        <p className="model-footnote">连接测试会发送一条简短请求，可能消耗少量 Token；测试通过不会自动保存。</p>
        {settings.configured && <details className="model-remove"><summary>移除个人配置</summary><p>移除后回到系统默认模型，历史用量仍可查看。</p><button type="button" disabled={busy !== null} onClick={() => void remove()}>{busy === 'delete' ? '正在移除…' : '确认移除配置'}</button></details>}
      </form>
      <aside className="model-settings-aside">
        <section className="model-info-card"><span className="section-kicker">当前配置</span><h3>模型各司其职</h3><dl><dt>系统默认聊天模型</dt><dd>{settings.systemModel || '未设置'}</dd><dt>系统向量模型</dt><dd>{settings.embeddingModel || '未设置'}</dd></dl><p>本页修改聊天模型。笔记检索继续使用系统向量模型，保持已有索引与查询处于同一向量空间。</p></section>
        <section className="model-info-card"><h3>选择正确的协议</h3><p>支持 OpenAI 兼容的 Chat Completions 接口，例如 DeepSeek、OpenAI 及兼容服务。Anthropic 原生 Messages 与 OpenAI Responses 暂不支持。</p><p>本地模型与内网地址需由管理员开启访问权限。</p></section>
        <section className="model-info-card"><h3>关于模型用量</h3><p>用量来自后端实际调用。平台没有返回 Token 时会标为“未返回”，不会用猜测值代替。费用根据调用时的单价计算，仅供参考。</p></section>
      </aside>
    </div>
  )
}
