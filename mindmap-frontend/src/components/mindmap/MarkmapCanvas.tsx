import { useEffect, useMemo, useRef, useState } from 'react'
import { parse } from '@markmap/parse'
import { toPlainText, type MarkmapNode } from '@markmap/core'
import { Markmap } from '@markmap/view'
import { downloadTextFile, sanitizeFileName } from '../../lib/download'
import { buildMarkmapHtml } from '../../lib/markmap'

interface Props {
  content: string
  title: string
}

function TextOutline({ node }: { node: MarkmapNode }) {
  return <li>{toPlainText(node.content) || '笔记'}
    {!!node.children.length && <ul>{node.children.map((child) => <TextOutline key={child.id} node={child} />)}</ul>}
  </li>
}

export default function MarkmapCanvas({ content, title }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const viewRef = useRef<Markmap | null>(null)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const markdown = content
  const [renderedMarkdown, setRenderedMarkdown] = useState(markdown)
  const updating = markdown !== renderedMarkdown
  const empty = !markdown.trim()
  // 输入停止片刻后布局；不保存、不发起同步或模型请求。
  useEffect(() => {
    const timer = window.setTimeout(() => setRenderedMarkdown(markdown), 250)
    return () => window.clearTimeout(timer)
  }, [markdown])

  const parsed = useMemo(() => {
    if (!renderedMarkdown.trim()) return { root: null, error: '' }
    try {
      const { root } = parse(renderedMarkdown)
      if (!toPlainText(root.content).trim()) root.content = [{ type: 'text', value: title || '笔记' }]
      return { root, error: '' }
    } catch {
      return { root: null, error: '这段 Markdown 暂时无法生成导图，请检查格式后重试。' }
    }
  }, [renderedMarkdown, title])

  useEffect(() => {
    if (!svgRef.current) return
    const view = new Markmap(svgRef.current, {
      duration: 0, foldLevel: 2, wrapWidth: 240, fitPadding: 24, fitMaxScale: 1.2,
      colorScheme: 'light'
    })
    viewRef.current = view
    const observer = new ResizeObserver(() => view.fit())
    observer.observe(svgRef.current)
    return () => { observer.disconnect(); view.destroy(); viewRef.current = null }
  }, [])

  useEffect(() => {
    if (!parsed.root || !viewRef.current) return
    try {
      viewRef.current.setTree(parsed.root)
      viewRef.current.fit()
      setError('')
    } catch {
      setError('Markmap 布局失败，请调整笔记内容或切换可编辑导图。')
    }
  }, [parsed])

  async function exportHtml() {
    if (exporting || empty) return
    setExporting(true)
    try {
      const html = await buildMarkmapHtml(title, markdown)
      downloadTextFile(`${sanitizeFileName(title, 'note')}-markmap.html`, html, 'text/html;charset=utf-8')
      setError('')
    } catch { setError('导出 Markmap 失败，请重试。') }
    finally { setExporting(false) }
  }

  function exportSvg() {
    if (!svgRef.current || empty || updating || error || parsed.error) return
    const svg = svgRef.current.cloneNode(true) as SVGSVGElement
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    svg.setAttribute('width', String(svgRef.current.clientWidth))
    svg.setAttribute('height', String(svgRef.current.clientHeight))
    // cloneNode 已保留 Markmap 的主题 class，内嵌样式在独立 SVG 中仍生效。
    downloadTextFile(`${sanitizeFileName(title, 'note')}-markmap.svg`, new XMLSerializer().serializeToString(svg), 'image/svg+xml;charset=utf-8')
  }

  const unavailable = empty || updating || !!parsed.error || !!error
  return <div className="markmap-pane">
    <div className="markmap-toolbar">
      <button disabled={unavailable} onClick={() => viewRef.current?.fit()}>适应画布</button>
      <button disabled={unavailable} onClick={() => { viewRef.current?.expandAll(); viewRef.current?.fit() }}>全部展开</button>
      <button disabled={unavailable} onClick={() => { viewRef.current?.foldToLevel(1); viewRef.current?.fit() }}>收起分支</button>
      <button disabled={unavailable} aria-label="放大 Markmap" onClick={() => viewRef.current?.zoomIn()}>＋</button>
      <button disabled={unavailable} aria-label="缩小 Markmap" onClick={() => viewRef.current?.zoomOut()}>−</button>
      <button disabled={empty || exporting} onClick={() => void exportHtml()}>{exporting ? '正在导出…' : '导出 Markmap'}</button>
      <button disabled={unavailable} onClick={exportSvg} title="导出当前缩放与折叠状态下的画面">导出当前 SVG</button>
      <button disabled={empty} onClick={() => downloadTextFile(`${sanitizeFileName(title, 'note')}-大纲.md`, markdown)}>导出大纲</button>
      <button disabled={!parsed.root} aria-expanded={outlineOpen} onClick={() => setOutlineOpen(!outlineOpen)}>文字大纲</button>
    </div>
    <p className="markmap-hint">按当前笔记的标题和列表生成分支，段落保留为节点备注；未保存的修改也会显示。修改笔记即可更新，不自动归纳。
      {' '}点击圆圈折叠分支、备注标记查看正文，拖动画布平移。节点编辑请切换「可编辑导图」。</p>
    {outlineOpen && parsed.root && <div className="markmap-text-outline" aria-label="Markmap 文字大纲"><ul><TextOutline node={parsed.root} /></ul></div>}
    <div className="markmap-viewport">
      <svg ref={svgRef} className="markmap-svg" role="img" aria-label={`${title}的 Markmap 导图`}
        style={empty || parsed.error ? { visibility: 'hidden' } : undefined} />
      {empty && <div className="markmap-empty">在左侧写下笔记，用 # 标题和列表组织内容，即可生成 Markmap。此模式不调用模型。</div>}
      {(error || parsed.error) && <div className="markmap-render-status" role="alert">{error || parsed.error}</div>}
      {!empty && updating && <div className="markmap-render-status" role="status">正在更新本地导图…</div>}
    </div>
  </div>
}
