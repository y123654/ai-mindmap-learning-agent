import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { HomePage } from '../src/pages/HomePage'
import { getDocument, renameDocument, saveDocumentContent } from '../src/api/documents'

const state = vi.hoisted(() => ({
  mindmap: null, job: null, animation: null, starting: false, nodeBusy: false,
  editState: null, notice: null, recovery: null,
  loadMindmap: vi.fn().mockResolvedValue(undefined), startSync: vi.fn().mockResolvedValue(undefined),
  resumeActiveJob: vi.fn().mockResolvedValue(undefined), reset: vi.fn(), retrySync: vi.fn(),
  onAnimationDone: vi.fn(), skipAnimation: vi.fn(), continueRecoveredAnimation: vi.fn(),
  cancelJob: vi.fn(), requestAddChild: vi.fn(), requestEditNode: vi.fn(), requestDeleteNode: vi.fn(),
  acceptRemoval: vi.fn(), keepNode: vi.fn(), saveNodePosition: vi.fn(), resetLayout: vi.fn(),
  confirmEdit: vi.fn(), closeEditDialog: vi.fn()
}))
vi.mock('../src/stores/mindmapStore', () => ({ useMindMapStore: (select: (s: typeof state) => unknown) => select(state) }))
vi.mock('../src/stores/authStore', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: { id: 'user-1' } }) }))
vi.mock('../src/api/documents', () => ({ getDocument: vi.fn(), saveDocumentContent: vi.fn(), renameDocument: vi.fn(), createDocument: vi.fn() }))
vi.mock('../src/components/editor/MarkdownEditor', () => ({ MarkdownEditor: ({ value, onChange, editable }: {value: string; onChange: (v: string) => void; editable: boolean}) => <textarea aria-label="笔记正文" value={value} disabled={!editable} onChange={(e) => onChange(e.target.value)} /> }))
vi.mock('../src/components/mindmap/MindMapCanvas', () => ({ MindMapCanvas: () => <div>导图画布</div> }))
vi.mock('../src/components/mindmap/MarkmapCanvas', () => ({ default: ({ content }: { content: string }) => <div data-testid="markmap-preview">{content}</div> }))
vi.mock('../src/components/question/QuestionPanel', () => ({ QuestionPanel: () => null }))
const document = { id: 'doc-1', title: '数据结构', content: '# 原始内容', contentVersion: 3, sourceType: 'MANUAL', status: 'ACTIVE', createdAt: '', updatedAt: '' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getDocument).mockResolvedValue(document)
  vi.mocked(saveDocumentContent).mockResolvedValue({ documentId: 'doc-1', contentVersion: 4, savedAt: '' })
})

async function edit() {
  render(<HomePage initialDocumentId="doc-1" />)
  await waitFor(() => expect((screen.getByLabelText('笔记正文') as HTMLTextAreaElement).disabled).toBe(false))
  fireEvent.change(screen.getByLabelText('笔记正文'), { target: { value: '# 新内容' } })
}

function generateEditableMap() {
  fireEvent.click(screen.getByRole('button', { name: '生成思维导图' }))
  fireEvent.click(screen.getByRole('radio', { name: /AI 归纳 · 可编辑导图/ }))
  fireEvent.click(screen.getByRole('button', { name: '生成可编辑导图', exact: true }))
}

describe('笔记编辑与同步', () => {
  it('先保存修改，再用服务器返回的新版本同步', async () => {
    await edit()
    generateEditableMap()
    await waitFor(() => expect(state.startSync).toHaveBeenCalledWith('doc-1', 4))
    expect(saveDocumentContent).toHaveBeenCalledWith('doc-1', '# 新内容', 3)
  })
  it('保存失败时保留草稿，不启动同步', async () => {
    vi.mocked(saveDocumentContent).mockRejectedValueOnce(new Error('版本冲突，请先确认内容'))
    await edit()
    generateEditableMap()
    await screen.findByText('版本冲突，请先确认内容')
    expect(state.startSync).not.toHaveBeenCalled()
    expect(JSON.parse(sessionStorage.getItem('aimindmap.draft.user-1.doc-1')!).content).toBe('# 新内容')
  })
  it('重新打开时恢复草稿，保留原版本以免覆盖服务器更新', async () => {
    sessionStorage.setItem('aimindmap.draft.user-1.doc-1', JSON.stringify({ content: '# 未保存的思考', version: 2 }))
    render(<HomePage initialDocumentId="doc-1" />)
    await screen.findByText('服务器笔记已更新。草稿已保留，请先导出备份，确认内容后重新打开笔记。')
    expect((screen.getByLabelText('笔记正文') as HTMLTextAreaElement).value).toBe('# 未保存的思考')
    fireEvent.click(screen.getByRole('button', { name: '保存笔记 · 未保存' }))
    await waitFor(() => expect(saveDocumentContent).toHaveBeenCalledWith('doc-1', '# 未保存的思考', 2))
  })
  it('没有笔记时给出创建入口，不出现无法保存的编辑器', () => {
    render(<HomePage initialDocumentId={null} />)
    expect(screen.queryByLabelText('笔记正文')).toBeNull()
    expect(screen.getByRole('button', { name: /创建第一篇笔记/ })).toBeTruthy()
  })
  it('Escape 取消标题编辑，不误触失焦重命名', async () => {
    render(<HomePage initialDocumentId="doc-1" />)
    await waitFor(() => expect((screen.getByLabelText('笔记标题') as HTMLInputElement).value).toBe('数据结构'))
    const title = screen.getByLabelText('笔记标题')
    title.focus()
    fireEvent.change(title, { target: { value: '不应保存的标题' } })
    fireEvent.keyDown(title, { key: 'Escape' })
    expect(renameDocument).not.toHaveBeenCalled()
    expect((title as HTMLInputElement).value).toBe('数据结构')
  })
  it('Markmap 使用当前未保存笔记，不保存、不启动 AI 同步', async () => {
    await edit()
    fireEvent.click(screen.getByRole('button', { name: '生成思维导图' }))
    expect((screen.getByRole('radio', { name: /Markmap 快速导图/ }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '生成 Markmap · 0 Token' }))
    expect((await screen.findByTestId('markmap-preview')).textContent).toContain('# 新内容')
    expect(state.startSync).not.toHaveBeenCalled()
    expect(saveDocumentContent).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('aimindmap.draft.user-1.doc-1')).toContain('# 新内容')
    fireEvent.change(screen.getByLabelText('笔记正文'), { target: { value: '# 边写边看' } })
    expect(screen.getByTestId('markmap-preview').textContent).toContain('# 边写边看')
    expect(state.startSync).not.toHaveBeenCalled()
  })
  it('切换显示形式不触发生成，并记住当前笔记的选择', async () => {
    await edit()
    fireEvent.click(screen.getByRole('button', { name: 'Markmap', exact: true }))
    await screen.findByTestId('markmap-preview')
    expect(JSON.parse(sessionStorage.getItem('aimindmap.presentation.user-1.doc-1')!).mode).toBe('markmap')
    fireEvent.click(screen.getByRole('button', { name: '可编辑导图', exact: true }))
    expect(screen.getByText('导图画布')).toBeTruthy()
    expect(state.startSync).not.toHaveBeenCalled()
    expect(saveDocumentContent).not.toHaveBeenCalled()
  })
  it('取消方式选择后不保存也不启动生成', async () => {
    await edit()
    fireEvent.click(screen.getByRole('button', { name: '生成思维导图' }))
    fireEvent.click(screen.getByRole('button', { name: '取消', exact: true }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(state.startSync).not.toHaveBeenCalled()
    expect(saveDocumentContent).not.toHaveBeenCalled()
  })
  it('可以用 Escape 关闭生成方式选择，并恢复按钮焦点', async () => {
    await edit()
    const trigger = screen.getByRole('button', { name: '生成思维导图' })
    trigger.focus()
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.document.activeElement).toBe(trigger)
    expect(state.startSync).not.toHaveBeenCalled()
  })
})
