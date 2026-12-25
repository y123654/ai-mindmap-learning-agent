import type { MindMapNode } from '../types/mindmap'

const inlineText = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/[\\`*_[\]<>]/g, '\\$&')

/** 只转换已有节点，不调用模型；后端节点摘要作为 Markmap 备注保留。 */
export function graphToMarkmapMarkdown(root: MindMapNode | null): string {
  if (!root) return ''
  const lines = [`# ${inlineText(root.label)}`]
  if (root.summary) lines.push('', inlineText(root.summary), '')
  const walk = (node: MindMapNode, depth: number) => {
    const indent = '  '.repeat(depth)
    lines.push(`${indent}- ${inlineText(node.label)}`)
    if (node.summary) lines.push('', `${indent}  ${inlineText(node.summary)}`, '')
    node.children.forEach((child) => walk(child, depth + 1))
  }
  root.children.forEach((node) => walk(node, 0))
  return `${lines.join('\n')}\n`
}

/** 客户端随应用打包，导出无需外部 CDN，更不调用模型接口。 */
export async function buildMarkmapHtml(title: string, markdown: string): Promise<string> {
  const [{ createPage }, { default: script }] = await Promise.all([
    import('@markmap/page'), import('@markmap/page/client.js?raw')
  ])
  return createPage({ title, data: { markdown, images: {}, toolbar: true }, script })
    .replace('<html lang="en">', '<html lang="zh-CN">')
}
