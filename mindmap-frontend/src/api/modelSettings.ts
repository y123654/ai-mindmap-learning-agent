import { apiJson } from '../lib/http'

export interface ModelSettings {
  configured: boolean
  displayName: string
  protocol: 'OPENAI_COMPATIBLE'
  baseUrl: string
  model: string
  maskedApiKey: string
  enabled: boolean
  inputPrice: number | null
  outputPrice: number | null
  version: number
  updatedAt: string | null
  encryptionReady: boolean
  systemModel: string
  embeddingModel: string
}
export interface ModelSettingsInput {
  displayName: string
  protocol: 'OPENAI_COMPATIBLE'
  baseUrl: string
  model: string
  apiKey?: string
  enabled: boolean
  inputPrice: number | null
  outputPrice: number | null
  version: number
}
export interface ConnectionTest { success: boolean; message: string; elapsedMs: number }
export interface ModelUsage {
  days: number
  totals: { calls: number; successes: number; failures: number; inputTokens: number; outputTokens: number; unknownUsageCalls: number; estimatedCost: number; unpricedCalls: number; averageLatencyMs: number }
  daily: { date: string; calls: number; tokens: number }[]
  recent: { id: number; model: string; operation: string; outcome: string; inputTokens: number | null; outputTokens: number | null; elapsedMs: number; estimatedCost: number | null; createdAt: string }[]
}
export const getModelSettings = () => apiJson<ModelSettings>('/api/model-settings', {}, '读取模型设置失败')
export const saveModelSettings = (json: ModelSettingsInput) => apiJson<ModelSettings>('/api/model-settings', { method: 'PUT', json }, '保存模型设置失败')
export const testModelConnection = (json: ModelSettingsInput) => apiJson<ConnectionTest>('/api/model-settings/test', { method: 'POST', json }, '连接测试失败')
export const deleteModelSettings = (version: number) => apiJson<void>(`/api/model-settings?version=${version}`, { method: 'DELETE' }, '移除模型设置失败')
export const getModelUsage = (days: number) => apiJson<ModelUsage>(`/api/model-settings/usage?days=${days}`, {}, '读取模型用量失败')
