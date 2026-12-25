import { useEffect, useState } from 'react'
import { getModelUsage, type ModelUsage } from '../../api/modelSettings'
const number = (value: number) => value.toLocaleString('zh-CN')
const operationNames: Record<string, string> = { assistant: '学习助手', mindmap_sync: '导图归纳', question_generation: '生成题目', question_regeneration: '重生成题目', connection_test: '连接测试', session_summary: '会话摘要', memory_merge: '记忆整理' }
export function ModelUsagePanel() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<ModelUsage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true); setError('')
    getModelUsage(days).then(value => { if (!cancelled) setData(value) }).catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : '获取用量失败') }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [days, refresh])
  const total = data?.totals
  const max = Math.max(1, ...data?.daily.map(d => d.tokens) ?? [])
  return (
    <section className="model-usage-panel">
      <div className="usage-toolbar"><div><h3>每一次调用，都有迹可循</h3><p>按 UTC 自然日统计，包含连接测试；最近明细最多显示 50 条。</p></div><div><label><span className="sr-only">统计时间范围</span><select aria-label="统计时间范围" value={days} onChange={e => setDays(Number(e.target.value))}><option value={7}>最近 7 天</option><option value={30}>最近 30 天</option><option value={90}>最近 90 天</option></select></label><button onClick={() => setRefresh(v => v + 1)} disabled={loading}>刷新用量</button></div></div>
      {loading && <p role="status" className="settings-state">正在汇总用量…</p>}
      {error && <p role="alert" className="settings-feedback is-error">{error}</p>}
      {!loading && !error && total && data && <>
        <div className="usage-stat-grid">
          <article><span>调用次数</span><strong>{number(total.calls)}</strong><small>成功 {number(total.successes)} · 失败 {number(total.failures)}</small></article>
          <article><span>输入 Token</span><strong>{number(total.inputTokens)}</strong><small>仅统计平台已返回的数据</small></article>
          <article><span>输出 Token</span><strong>{number(total.outputTokens)}</strong><small>{number(total.unknownUsageCalls)} 次调用未返回完整用量</small></article>
          <article><span>已知费用估算</span><strong>{total.calls > 0 && total.unpricedCalls === total.calls ? '—' : `¥${Number(total.estimatedCost).toFixed(4)}`}</strong><small>{number(total.unpricedCalls)} 次无法估算 · 非实际账单</small></article>
        </div>
        {total.calls === 0 ? <div className="empty-page"><h3>还没有模型调用记录</h3><p>保存模型并使用助手、导图归纳或出题后，用量会显示在这里。连接测试也会留下记录。</p></div> : <>
          <div className="usage-chart-card"><div className="usage-chart-title"><h3>每日 Token 用量</h3><span>平均耗时 {number(total.averageLatencyMs)} ms</span></div><div className="usage-bars" aria-label="每日 Token 用量">{data.daily.map(day => <div className="usage-bar-row" key={day.date}><span>{day.date.slice(5)}</span><meter min={0} max={max} value={day.tokens} aria-label={`${day.date} Token`} /><strong>{number(day.tokens)}</strong><small>{day.calls} 次</small></div>)}</div></div>
          <div className="usage-table-card"><h3>最近调用</h3><div className="usage-table-scroll"><table><caption className="sr-only">最近 50 条模型调用记录</caption><thead><tr><th>时间</th><th>模型 / 用途</th><th>状态</th><th>输入 / 输出</th><th>耗时</th><th>估算（元）</th></tr></thead><tbody>{data.recent.map(row => <tr key={row.id}><td>{new Date(row.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC</td><td><strong>{row.model}</strong><small>{operationNames[row.operation] ?? row.operation}</small></td><td><span className={row.outcome === 'SUCCESS' ? 'usage-status' : 'usage-status is-error'}>{row.outcome === 'SUCCESS' ? '成功' : '失败'}</span></td><td>{row.inputTokens == null ? '未返回' : number(row.inputTokens)} / {row.outputTokens == null ? '未返回' : number(row.outputTokens)}</td><td>{number(row.elapsedMs)} ms</td><td>{row.estimatedCost == null ? '无法估算' : Number(row.estimatedCost).toFixed(6)}</td></tr>)}</tbody></table></div></div>
        </>}
      </>}
    </section>
  )
}
