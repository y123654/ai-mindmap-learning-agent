import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ReviewTestPage } from '../src/pages/ReviewTestPage'
import { listAllQuestions } from '../src/api/questions'
import { NotesView } from '../src/components/notes/NotesView'
import type { QuestionListItem } from '../src/types/question'
vi.mock('../src/api/questions', () => ({ listAllQuestions: vi.fn() }))

const validQuestion = (i: number) => ({ id: `q-${i}`, questionType: 'short_answer', stem: `什么是知识点 ${i}？`, answer: { referenceAnswer: '参考答案' }, options: null, difficulty: 'easy' }) as QuestionListItem

beforeEach(() => vi.mocked(listAllQuestions).mockResolvedValue(Array.from({ length: 10 }, (_, i) => validQuestion(i))))

describe('复习测试', () => {
  it('空白简答不能提交后自评为正确', async () => {
    render(<ReviewTestPage />)
    fireEvent.click(await screen.findByRole('button', { name: '开始练习' }))
    const submit = screen.getByRole('button', { name: '提交并看参考答案' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('简答题作答'), { target: { value: '我的理解' } })
    expect(submit.disabled).toBe(false)
    fireEvent.click(submit)
    expect((screen.getByRole('button', { name: '下一题' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '答对了' }))
    expect((screen.getByRole('button', { name: '下一题' }) as HTMLButtonElement).disabled).toBe(false)
  })
  it('缺少正确答案的题目不进入可用题库', async () => {
    vi.mocked(listAllQuestions).mockResolvedValue([...Array.from({ length: 9 }, (_, i) => validQuestion(i)), { ...validQuestion(10), answer: {} }])
    render(<ReviewTestPage />)
    await screen.findByText('暂时无法开始练习')
    expect(screen.queryByRole('button', { name: '开始练习' })).toBeNull()
  })
})

describe('笔记查找', () => {
  it('可按标题、正文摘要搜索，并通过键盘打开笔记', async () => {
    const onOpenDocument = vi.fn()
    const documents = [
      { id: 'a', title: '数据结构', contentPreview: '树和图', updatedAt: '2026-12-20', contentVersion: 1 },
      { id: 'b', title: '操作系统', contentPreview: '进程与线程', updatedAt: '2026-12-21', contentVersion: 1 }
    ]
    render(<NotesView documents={documents as never} loading={false} error="" currentDocumentId={null} onOpenDocument={onOpenDocument} onCreateDocument={vi.fn()} onRenameDocument={vi.fn()} onDeleteDocument={vi.fn()} onDeleteDocuments={vi.fn()} onDocumentsChanged={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('搜索笔记'), { target: { value: '线程' } })
    expect(screen.queryByText('数据结构')).toBeNull()
    fireEvent.keyDown(screen.getByLabelText('打开笔记：操作系统'), { key: 'Enter' })
    expect(onOpenDocument).toHaveBeenCalledWith('b')
    fireEvent.change(screen.getByLabelText('搜索笔记'), { target: { value: '没有的课程' } })
    fireEvent.click(screen.getByRole('button', { name: '清除搜索' }))
    await waitFor(() => expect(screen.getByText('数据结构')).toBeTruthy())
  })
})
