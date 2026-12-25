import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ModelSettingsPanel } from '../src/components/settings/ModelSettingsPanel'
import { ModelUsagePanel } from '../src/components/settings/ModelUsagePanel'
import { getModelSettings, saveModelSettings, testModelConnection, getModelUsage } from '../src/api/modelSettings'
vi.mock('../src/api/modelSettings', () => ({ getModelSettings: vi.fn(), saveModelSettings: vi.fn(), testModelConnection: vi.fn(), deleteModelSettings: vi.fn(), getModelUsage: vi.fn() }))
const saved = { configured: true, displayName: '课程模型', protocol: 'OPENAI_COMPATIBLE' as const, baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', maskedApiKey: '********', enabled: true, inputPrice: null, outputPrice: null, version: 1, updatedAt: null, encryptionReady: true, systemModel: 'system-chat', embeddingModel: 'text-embedding-v3' }
beforeEach(() => { vi.clearAllMocks(); vi.mocked(getModelSettings).mockResolvedValue(saved); vi.mocked(saveModelSettings).mockResolvedValue({ ...saved, version: 2 }); vi.mocked(testModelConnection).mockResolvedValue({ success: true, message: '连接成功', elapsedMs: 42 }) })

describe('个人模型设置', () => {
  it('读取后密钥输入框为空，保存时不会把星号当作真实密钥发送', async () => {
    render(<ModelSettingsPanel />)
    const key = await screen.findByLabelText(/API Key/)
    expect((key as HTMLInputElement).type).toBe('password')
    expect((key as HTMLInputElement).value).toBe('')
    fireEvent.click(screen.getByRole('button', { name: '保存设置' }))
    await waitFor(() => expect(saveModelSettings).toHaveBeenCalledTimes(1))
    expect(vi.mocked(saveModelSettings).mock.calls[0][0].apiKey).toBeUndefined()
  })
  it('测试使用当前填写的密钥，成功后也不会自动保存', async () => {
    render(<ModelSettingsPanel />)
    fireEvent.change(await screen.findByLabelText(/API Key/), { target: { value: 'sk-new-key' } })
    fireEvent.click(screen.getByRole('button', { name: '测试连接' }))
    await screen.findByText(/连接成功.*42/)
    expect(testModelConnection).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'sk-new-key' }))
    expect(saveModelSettings).not.toHaveBeenCalled()
  })
  it('成功保存后清空内存中的密钥输入', async () => {
    render(<ModelSettingsPanel />)
    const key = await screen.findByLabelText(/API Key/)
    fireEvent.change(key, { target: { value: 'sk-new-key' } })
    fireEvent.click(screen.getByRole('button', { name: '保存设置' }))
    await screen.findByText(/设置已保存，后续助手/)
    expect((key as HTMLInputElement).value).toBe('')
    expect(localStorage.length).toBe(0)
  })
  it('修改地址后要求重新填写密钥', async () => {
    render(<ModelSettingsPanel />)
    fireEvent.change(await screen.findByLabelText('API 地址'), { target: { value: 'https://new.example.com/v1' } })
    expect((screen.getByLabelText(/API Key/) as HTMLInputElement).required).toBe(true)
  })
  it('后端未配置加密时禁用保存，并允许测试连接', async () => {
    vi.mocked(getModelSettings).mockResolvedValue({ ...saved, encryptionReady: false })
    render(<ModelSettingsPanel />)
    await screen.findByText(/后端尚未启用密钥加密存储/)
    expect((screen.getByRole('button', { name: '保存设置' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: '测试连接' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('模型用量', () => {
  it('没有记录时提供真实的空状态，不显示演示费用', async () => {
    vi.mocked(getModelUsage).mockResolvedValue({ days: 30, totals: { calls: 0, successes: 0, failures: 0, inputTokens: 0, outputTokens: 0, unknownUsageCalls: 0, estimatedCost: 0, unpricedCalls: 0, averageLatencyMs: 0 }, daily: [], recent: [] })
    render(<ModelUsagePanel />)
    await screen.findByText('还没有模型调用记录')
    expect(getModelUsage).toHaveBeenCalledWith(30)
    fireEvent.change(screen.getByLabelText('统计时间范围'), { target: { value: '7' } })
    await waitFor(() => expect(getModelUsage).toHaveBeenCalledWith(7))
  })
})
