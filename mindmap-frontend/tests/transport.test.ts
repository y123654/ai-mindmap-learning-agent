import { describe, expect, it, vi } from 'vitest'
import { parseResponse } from '../src/lib/apiError'
import { streamAssistantMessage } from '../src/api/assistant'

function response(chunks: string[]) {
  return new Response(new ReadableStream({ start(controller) {
    for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
    controller.close()
  }}), { headers: { 'Content-Type': 'text/event-stream' } })
}

describe('接口异常与流式回答', () => {
  it('拒绝 200 状态的 HTML 错误页，而不是返回 undefined 引发后续白屏', async () => {
    await expect(parseResponse(new Response('<html>代理错误</html>'), '失败')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it('删除接口的 204 响应无需 JSON', async () => {
    await expect(parseResponse(new Response(null, { status: 204 }), '失败')).resolves.toBeUndefined()
  })
  it('CRLF 分隔符跨网络分块时仍正确解析，并完成回调', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(['event: delta\r\ndata: {"content":"知识"}\r', '\n\r', '\nevent: completed\r\ndata: {}\r\n\r\n'])))
    const onDelta = vi.fn(), onCompleted = vi.fn()
    await streamAssistantMessage('session-1', '你好', { onDelta, onCompleted })
    expect(onDelta).toHaveBeenCalledWith('知识')
    expect(onCompleted).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
  it('网络流提前关闭时明确报错，不将半截回答当成成功', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(['event: delta\ndata: {"content":"部分回答"}\n\n'])))
    const onDelta = vi.fn(), onCompleted = vi.fn()
    await expect(streamAssistantMessage('session-1', '你好', { onDelta, onCompleted })).rejects.toThrow('回答连接已中断')
    expect(onDelta).toHaveBeenCalledWith('部分回答')
    expect(onCompleted).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
