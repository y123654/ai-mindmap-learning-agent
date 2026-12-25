import { describe, expect, it, vi } from 'vitest'
import { parse } from '@markmap/parse'
import { toPlainText } from '@markmap/core'
import { buildMarkmapHtml, graphToMarkmapMarkdown } from '../src/lib/markmap'
import type { MindMapNode } from '../src/types/mindmap'

function node(label: string, summary: string | null, children: MindMapNode[] = []): MindMapNode {
  return { id: label, label, summary, children, sourceType: 'ai_enhanced', sourceBlockId: null,
    sourceAnchor: null, sourcePath: [], manuallyEdited: false, manualLocked: false, status: 'active', layout: null }
}

describe('Markmap 本地转换与导出', () => {
  it('已有 AI 节点转换后保留标题、子节点和摘要，特殊字符保持为文字', () => {
    const markdown = graphToMarkmapMarkdown(node('课程 <script>', '根摘要', [node('[知识点](https://example.org)', '原有摘要')]))
    const root = parse(markdown).root
    expect(toPlainText(root.content)).toBe('课程 <script>')
    expect(toPlainText(root.children[0].content)).toBe('[知识点](https://example.org)')
    expect(JSON.stringify(root.children[0].notes)).toContain('原有摘要')
    expect(JSON.stringify(root.notes)).toContain('根摘要')
  })
  it('笔记按标题和列表生成分支，普通段落作为备注保留', () => {
    const root = parse('# 课程\n\n## 第一章\n\n完整的段落原文，不做 AI 压缩。\n\n- 要点一\n- 要点二').root
    expect(toPlainText(root.content)).toBe('课程')
    expect(root.children.map((n) => toPlainText(n.content))).toEqual(['第一章'])
    expect(root.children[0].children.map((n) => toPlainText(n.content))).toEqual(['要点一', '要点二'])
    expect(JSON.stringify(root.children[0].notes)).toContain('完整的段落原文，不做 AI 压缩。')
  })
  it('HTML 内嵌客户端，无需下载脚本或请求模型，正文不能跳出 JSON script', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('不应联网'))
    const markdown = '# 标题\n\n</script><script>alert(1)</script>'
    const html = await buildMarkmapHtml('测试 <标题>', markdown)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(html).not.toContain('<script src=')
    expect(html).toContain('<html lang="zh-CN">')
    const data = html.match(/id="markmap-data">([\s\S]*?)<\/script>/)?.[1]
    expect(data).toBeTruthy()
    expect(JSON.parse(data!).markdown).toBe(markdown)
    expect(html).not.toContain('</script><script>alert(1)</script>')
    expect(html).toContain('测试 &#60;标题&#62;')
  })
})
