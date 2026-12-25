import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../src/App'
vi.mock('../src/stores/authStore', () => ({ useAuthStore: () => ({ initialized: true, user: { id: 'user-1', username: '学习者', major: '计算机' }, bootstrap: vi.fn(), logout: vi.fn() }) }))
vi.mock('../src/api/documents', () => ({ listDocuments: vi.fn().mockResolvedValue([]), createDocument: vi.fn(), renameDocument: vi.fn(), deleteDocument: vi.fn() }))
vi.mock('../src/pages/HomePage', () => ({ HomePage: function EditorState() { const [value,setValue] = useState(''); return <input aria-label="编辑草稿" value={value} onChange={(e) => setValue(e.target.value)} /> } }))
vi.mock('../src/pages/ReviewTestPage', () => ({ ReviewTestPage: function QuizState() { const [value,setValue] = useState(''); return <input aria-label="答题进度" value={value} onChange={(e) => setValue(e.target.value)} /> } }))
vi.mock('../src/pages/NotesPage', () => ({ NotesPage: () => <p>笔记列表</p> }))
vi.mock('../src/pages/SettingsPage', () => ({ SettingsPage: () => <p>设置内容</p> }))

describe('导航时的状态保护', () => {
  it('切换页面再回来，编辑草稿和答题进度均不会丢失', async () => {
    window.history.replaceState(null, '', '/index')
    render(<App />)
    fireEvent.change(await screen.findByLabelText('编辑草稿'), { target: { value: '还未保存的内容' } })
    fireEvent.click(screen.getByRole('button', { name: '复习测试' }))
    fireEvent.change(await screen.findByLabelText('答题进度'), { target: { value: '已经答到第五题' } })
    fireEvent.click(screen.getByRole('button', { name: '笔记记录' }))
    await screen.findByText('笔记列表')
    fireEvent.click(screen.getByRole('button', { name: '学习工作台' }))
    await waitFor(() => expect((screen.getByLabelText('编辑草稿') as HTMLInputElement).value).toBe('还未保存的内容'))
    fireEvent.click(screen.getByRole('button', { name: '复习测试' }))
    expect((screen.getByLabelText('答题进度') as HTMLInputElement).value).toBe('已经答到第五题')
  })
})
