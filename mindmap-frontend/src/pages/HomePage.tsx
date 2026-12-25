import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { MarkdownEditor } from '../components/editor/MarkdownEditor'
import { MindMapCanvas } from '../components/mindmap/MindMapCanvas'
import { NodeEditDialog } from '../components/mindmap/NodeEditDialog'
import { QuestionPanel } from '../components/question/QuestionPanel'
import { createDocument, getDocument, renameDocument, saveDocumentContent } from '../api/documents'
import { downloadTextFile, sanitizeFileName } from '../lib/download'
import { LOCKED_STATUSES, type MindMapNode, type SyncJobStatus } from '../types/mindmap'
import { useMindMapStore } from '../stores/mindmapStore'
import { useAuthStore } from '../stores/authStore'
import { MindMapModeDialog, type MindMapMode } from '../components/mindmap/MindMapModeDialog'

const MarkmapCanvas = lazy(() => import('../components/mindmap/MarkmapCanvas'))

const DOCUMENT_ID_KEY = 'aimindmap.currentDocumentId'

const STAGE_TEXT: Record<string, string> = {
  PENDING: '排队中...',
  PARSING: '正在解析 Markdown...',
  DIFFING: '正在比较内容变化...',
  AI_GENERATING: 'AI 正在归纳普通段落（可能需要几十秒）...',
  VALIDATING: '正在校验操作并生成目标图...',
  READY: '动画准备中...',
  ANIMATING: '正在播放动画...'
}

const CANCELLABLE_STATUSES: SyncJobStatus[] = [
  'PENDING',
  'PARSING',
  'DIFFING',
  'AI_GENERATING',
  'VALIDATING'
]

interface HomePageProps {
  initialDocumentId: string | null
  initialShowQuestions?: boolean
  onCurrentDocumentChange?: (documentId: string) => void
  onDocumentsChanged?: () => void
  onQuestionPanelVisibilityChange?: (open: boolean) => void
}

export function HomePage({
  initialDocumentId,
  initialShowQuestions = false,
  onCurrentDocumentChange,
  onDocumentsChanged,
  onQuestionPanelVisibilityChange
}: HomePageProps) {

  const [documentId, setDocumentId] = useState<string | null>(initialDocumentId)
  const [title, setTitle] = useState('未命名文档')
  const [titleDraft, setTitleDraft] = useState('未命名文档')
  const [titleSaving, setTitleSaving] = useState(false)
  const [content, setContent] = useState('')
  const [version, setVersion] = useState(1)
  const [loading, setLoading] = useState(!!initialDocumentId)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [showQuestions, setShowQuestions] = useState(initialShowQuestions)
  const [showMapModes, setShowMapModes] = useState(false)
  const [presentation, setPresentation] = useState<{ key: string; mode: MindMapMode } | null>(null)
  const savedContentRef = useRef('')
  const skipTitleCommitRef = useRef(false)
  const userId = useAuthStore((state) => state.user?.id)
  const draftKey = documentId ? `aimindmap.draft.${userId}.${documentId}` : null
  const presentationKey = `aimindmap.presentation.${userId}.${documentId}`
  let storedPresentation: { mode?: MindMapMode } = {}
  try { storedPresentation = JSON.parse(window.sessionStorage.getItem(presentationKey) ?? '{}') ?? {} } catch { /* 默认展示可编辑导图 */ }
  const currentPresentation = presentation?.key === presentationKey ? presentation : storedPresentation
  const mapMode = currentPresentation.mode === 'markmap' ? 'markmap' : 'flow'

  function selectPresentation(mode: MindMapMode) {
    const next = { key: presentationKey, mode }
    setPresentation(next)
    try { window.sessionStorage.setItem(presentationKey, JSON.stringify(next)) } catch { /* 当前页仍可切换 */ }
  }

  const mindmap = useMindMapStore((s) => s.mindmap)
  const job = useMindMapStore((s) => s.job)
  const animation = useMindMapStore((s) => s.animation)
  const starting = useMindMapStore((s) => s.starting)
  const nodeBusy = useMindMapStore((s) => s.nodeBusy)
  const editState = useMindMapStore((s) => s.editState)
  const notice = useMindMapStore((s) => s.notice)
  const recovery = useMindMapStore((s) => s.recovery)
  const loadMindmap = useMindMapStore((s) => s.loadMindmap)
  const startSync = useMindMapStore((s) => s.startSync)
  const retrySync = useMindMapStore((s) => s.retrySync)
  const resumeActiveJob = useMindMapStore((s) => s.resumeActiveJob)
  const onAnimationDone = useMindMapStore((s) => s.onAnimationDone)
  const skipAnimationAction = useMindMapStore((s) => s.skipAnimation)
  const continueRecoveredAnimation = useMindMapStore((s) => s.continueRecoveredAnimation)
  const cancelJobAction = useMindMapStore((s) => s.cancelJob)
  const requestAddChild = useMindMapStore((s) => s.requestAddChild)
  const requestEditNode = useMindMapStore((s) => s.requestEditNode)
  const requestDeleteNode = useMindMapStore((s) => s.requestDeleteNode)
  const acceptRemoval = useMindMapStore((s) => s.acceptRemoval)
  const keepNode = useMindMapStore((s) => s.keepNode)
  const saveNodePositionAction = useMindMapStore((s) => s.saveNodePosition)
  const resetLayoutAction = useMindMapStore((s) => s.resetLayout)
  const confirmEdit = useMindMapStore((s) => s.confirmEdit)
  const closeEditDialog = useMindMapStore((s) => s.closeEditDialog)
  const resetMindmap = useMindMapStore((s) => s.reset)

  const locked = !!animation || (!!job && LOCKED_STATUSES.includes(job.status))

  useEffect(() => {
    // 恢复后台同步任务时显示动画画布，确保发布流程继续执行。
    if (locked || starting) selectPresentation('flow')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, starting])

  useEffect(() => {
    setTitleDraft(title)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, title])

  useEffect(() => {
    onQuestionPanelVisibilityChange?.(showQuestions)
  }, [showQuestions, onQuestionPanelVisibilityChange])

  useEffect(() => {
    if (!documentId) {
      resetMindmap()
      return
    }
    let cancelled = false
    setLoading(true)
    resetMindmap()
    Promise.all([getDocument(documentId), loadMindmap(documentId)])
      .then(([document]) => {
        if (cancelled) return
        setTitle(document.title)
        setContent(document.content)
        savedContentRef.current = document.content
        setVersion(document.contentVersion)
        setError('')
        try {
          const raw = draftKey && window.sessionStorage.getItem(draftKey)
          const draft = raw ? JSON.parse(raw) : null
          if (draft && typeof draft.content === 'string' && Number.isInteger(draft.version) && draft.content !== document.content) {
            setContent(draft.content)
            setVersion(draft.version)
            setMessage('已恢复本页未保存的草稿，请检查后保存。')
            if (draft.version !== document.contentVersion) {
              setError('服务器笔记已更新。草稿已保留，请先导出备份，确认内容后重新打开笔记。')
            }
          }
        } catch { /* 草稿不可用时仍正常打开服务器笔记 */ }
        return resumeActiveJob(documentId)
      })
      .catch((reason: Error) => {
        if (cancelled) return
        setError(reason.message)
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId])

  async function commitTitle() {
    if (skipTitleCommitRef.current) {
      skipTitleCommitRef.current = false
      return
    }
    if (!documentId || titleSaving) return
    const next = titleDraft.trim()
    if (next === title.trim()) {
      setTitleDraft(title)
      return
    }
    setTitleSaving(true)
    setError('')
    try {
      const updated = await renameDocument(documentId, next || '未命名文档')
      setTitle(updated.title)
      setTitleDraft(updated.title)
      onDocumentsChanged?.()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '重命名失败')
      setTitleDraft(title)
    } finally {
      setTitleSaving(false)
    }
  }

  async function persistContent(showMessage: boolean) {
    if (!documentId || saving) return version
    setSaving(true)
    setError('')
    try {
      const result = await saveDocumentContent(documentId, content, version)
      setVersion(result.contentVersion)
      savedContentRef.current = content
      try { if (draftKey) window.sessionStorage.removeItem(draftKey) } catch { /* 服务器保存已成功 */ }
      if (showMessage) setMessage('保存成功，刷新页面后内容仍会保留')
      onDocumentsChanged?.()
      return result.contentVersion
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败')
      throw reason
    } finally {
      setSaving(false)
    }
  }

  async function handleCreate() {
    if (saving || loading || syncing) return
    setError('')
    setMessage('')
    setSaving(true)
    try {
      const document = await createDocument('未命名文档')
      window.localStorage.setItem(DOCUMENT_ID_KEY, document.id)
      setDocumentId(document.id)
      setTitle(document.title)
      setContent(document.content)
      savedContentRef.current = ''
      setVersion(document.contentVersion)
      setMessage('新文档已创建')
      onCurrentDocumentChange?.(document.id)
      onDocumentsChanged?.()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '新建文档失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleSync() {
    if (!documentId || saving || syncing) return
    setMessage('')
    setError('')
    try {
      // 同步基于服务器上已保存的 Markdown；有未保存修改时先保存
      const currentVersion = content !== savedContentRef.current ? await persistContent(false) : version
      await startSync(documentId, currentVersion)
    } catch {
      // 错误已经写入 store.notice
    }
  }

  function handleGenerate(mode: MindMapMode) {
    setShowMapModes(false)
    selectPresentation(mode)
    setError('')
    if (mode === 'markmap') {
      setMessage('Markmap 已按当前笔记生成；修改笔记会自动更新，不消耗模型 Token。')
    } else {
      void handleSync()
    }
  }

  async function handleRetry() {
    if (!documentId || saving || syncing) return
    try {
      const currentVersion = content !== savedContentRef.current ? await persistContent(false) : version
      await retrySync(documentId, currentVersion)
    } catch { /* 保存失败已经显示错误，并保留草稿 */ }
  }

  function handleExportMarkdown() {
    try {
      const baseName = sanitizeFileName(titleDraft || title, 'mindmap-note')
      downloadTextFile(`${baseName}.md`, content)
    } catch (reason) {
      console.error('导出 Markdown 失败', reason)
      setError('导出 Markdown 失败，请重试')
    }
  }

  const dirty = content !== savedContentRef.current
  const syncing = starting || locked
  useEffect(() => {
    if (!draftKey || loading) return
    try {
      if (dirty) window.sessionStorage.setItem(draftKey, JSON.stringify({ content, version }))
      else window.sessionStorage.removeItem(draftKey)
    } catch { /* 存储空间不足时仍由离开页面提示保护编辑内容 */ }
  }, [content, version, dirty, draftKey, loading])

  useEffect(() => {
    if (!dirty) return
    const preventLoss = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventLoss)
    return () => window.removeEventListener('beforeunload', preventLoss)
  }, [dirty])

  useEffect(() => {
    const saveShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && window.location.pathname === '/index') {
        event.preventDefault()
        if (documentId && !loading && !saving && !locked) void persistContent(true).catch(() => {})
      }
    }
    window.addEventListener('keydown', saveShortcut)
    return () => window.removeEventListener('keydown', saveShortcut)
  })
  const graph = mindmap?.graph ?? { rootId: null, version: 1, tree: null }
  const cancellable =
    !!job && !animation && CANCELLABLE_STATUSES.includes(job.status)

  return (
    <>
      <header className="topbar home-topbar">
        <div>
          <h1>学习工作台</h1>
          <p>记录知识，理清脉络，再用练习检验理解。</p>
        </div>
        <div className="topbar-actions">
            <button onClick={handleCreate} disabled={saving || loading || syncing}>
              新建笔记
            </button>
            <button
              onClick={() => void persistContent(true).catch(() => {})}
              disabled={!documentId || saving || loading || locked}
            >
              {saving ? '保存中…' : dirty ? '保存笔记 · 未保存' : '保存笔记'}
            </button>
            <button
              onClick={handleExportMarkdown}
              disabled={loading}
              title="把左侧当前 Markdown 内容下载为 .md 文件（未保存的修改也会导出）"
            >
              导出
            </button>
            <button
              className="primary"
              onClick={() => setShowMapModes(true)}
              disabled={!documentId || loading || saving || syncing}
              title="选择 Markmap 快速生成，或 AI 归纳的可编辑导图"
            >
              {animation
                ? '动画播放中...'
                : starting
                  ? '生成中...'
                  : locked
                    ? '同步中...'
                    : '生成思维导图'}
            </button>
            {animation && (
              <button onClick={skipAnimationAction} disabled={nodeBusy}>
                跳过动画
              </button>
            )}
            {cancellable && (
              <button onClick={cancelJobAction} disabled={nodeBusy}>
                取消同步
              </button>
            )}
            <button onClick={() => { selectPresentation('flow'); setShowQuestions((value) => !value) }} disabled={!documentId || !mindmap?.graph.tree} aria-expanded={showQuestions} title={!mindmap?.graph.tree ? '请先生成可编辑导图，再基于节点生成题目' : '基于可编辑导图的节点出题，生成题目会调用模型'}>
              {showQuestions ? '收起题目面板' : '生成题目'}
            </button>
        </div>
      </header>

      {!documentId && !loading ? (
        <main className="workspace workspace-welcome">
          <section className="workbench-welcome">
            <span className="section-kicker">你的课程学习空间</span>
            <h2>把零散笔记，连成清晰的知识。</h2>
            <p>从一篇课程笔记开始，整理思维导图，生成练习，再向学习助手追问。</p>
            <button className="primary" onClick={handleCreate} disabled={saving}>{saving ? '正在创建…' : '＋ 创建第一篇笔记'}</button>
            <ol className="learning-steps"><li><span>01</span><strong>记录与整理</strong><p>编写 Markdown，或在笔记页导入 PDF 课件。</p></li><li><span>02</span><strong>看见知识结构</strong><p>同步生成导图，建立知识点之间的联系。</p></li><li><span>03</span><strong>练习与巩固</strong><p>围绕笔记出题，用复习测试检验学习成果。</p></li></ol>
          </section>
        </main>
      ) : <main className="workspace">
        <section className="panel editor-panel">
          <div className="panel-header">
            <input
              className="note-title-input"
              aria-label="笔记标题"
              maxLength={255}
              value={titleDraft}
              disabled={!documentId || loading || titleSaving}
              title="修改笔记名称，失焦或按 Enter 保存，Esc 取消"
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={() => void commitTitle()}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return
                if (event.key === 'Enter') event.currentTarget.blur()
                if (event.key === 'Escape') {
                  skipTitleCommitRef.current = true
                  setTitleDraft(title)
                  event.currentTarget.blur()
                }
              }}
            />
            <span>{dirty ? '未保存 · 草稿已暂存' : '已保存'} · 版本 {version}{locked ? ' · 同步中' : ''}</span>
          </div>
          <MarkdownEditor
            value={content}
            onChange={(next) => {
              setContent(next)
              if (message) setMessage('')
            }}
            editable={!!documentId && !loading && !saving && !locked}
          />
        </section>

        <section className="panel canvas-panel">
          <div className="panel-header">
            <div className="map-view-heading">
              <h2>思维导图</h2>
              <div className="map-view-switch" role="group" aria-label="导图显示形式">
                <button aria-pressed={mapMode === 'markmap'} disabled={syncing || loading}
                  title="按当前笔记生成 Markmap，不调用模型"
                  onClick={() => selectPresentation('markmap')}>Markmap</button>
                <button aria-pressed={mapMode === 'flow'} disabled={syncing || loading}
                  title="React Flow ＋ ELK，切换查看不调用模型"
                  onClick={() => selectPresentation('flow')}>可编辑导图</button>
                <button disabled={syncing || loading} onClick={() => setShowMapModes(true)}>方式说明</button>
              </div>
            </div>
            <span>
              {mapMode === 'markmap' ? '随笔记更新 · 0 Token'
                : `${mindmap ? `图版本：${mindmap.graphVersion}` : '生成后可编辑节点'}${locked ? ' · 锁定中' : ''}`}
            </span>
          </div>
          {documentId && (mapMode === 'markmap' ? (
            <Suspense fallback={<div className="map-view-loading" role="status">正在加载 Markmap…</div>}>
              <MarkmapCanvas key={documentId} content={content} title={title} />
            </Suspense>
          ) : (
            <MindMapCanvas
              graph={graph}
              animation={animation}
              locked={locked}
              exportFileName={title}
              onExportError={setError}
              onAddChild={(node: MindMapNode) => requestAddChild(node)}
              onEditNode={(node: MindMapNode) => requestEditNode(node)}
              onDeleteNode={(node: MindMapNode) => void requestDeleteNode(node)}
              onAcceptRemoval={(node: MindMapNode) => void acceptRemoval(node)}
              onKeepNode={(node: MindMapNode) => void keepNode(node)}
              onAnimationDone={(jobId) => void onAnimationDone(jobId)}
              onSaveNodePosition={(nodeId, x, y) => saveNodePositionAction(nodeId, x, y)}
              onResetLayout={() => resetLayoutAction()}
            />
          ))}
        </section>
      </main>}

      {showQuestions && documentId && mindmap && (
        <QuestionPanel mindmapId={mindmap.id} graph={mindmap.graph} />
      )}

      <footer className="statusbar" role="status" aria-live="polite">
        {loading && <span className="info">正在加载文档...</span>}
        {recovery && (
          <span className="info recovery-bar">
            检测到上次动画{recovery.status === 'ANIMATING' ? '播放中' : '已就绪'}
            {recovery.stale ? '（已超过 10 分钟）' : ''}：
            <button className="link-button" onClick={() => void continueRecoveredAnimation()}>
              继续播放动画
            </button>
            <button className="link-button" onClick={() => void skipAnimationAction()}>
              跳过动画直接发布
            </button>
          </span>
        )}
        {mapMode === 'flow' && job?.status === 'FAILED' && (
          <span className="error">
            同步失败：{job.errorMessage ?? '未知原因'}
            <button className="link-button" onClick={() => void handleRetry()}>
              重试
            </button>
          </span>
        )}
        {!recovery && job && job.status !== 'FAILED' && !animation && STAGE_TEXT[job.status] && (
          <span className="info">{STAGE_TEXT[job.status]}</span>
        )}
        {animation && <span className="info">正在播放思维导图生成动画，期间不能编辑...</span>}
        {starting && !animation && !job && (
          <span className="info">正在解析 Markdown 并生成思维导图...</span>
        )}
        {message && <span className="success">{message}</span>}
        {mapMode === 'flow' && notice && (
          <span className={notice.type === 'error' ? 'error' : notice.type === 'success' ? 'success' : 'info'}>
            {notice.text}
          </span>
        )}
        {error && <span className="error">{error}</span>}
        {!documentId && !loading && <span className="info">创建笔记后即可开始整理，也可以前往「笔记记录」导入 PDF。</span>}
        {documentId && !loading && !error && !notice && !message && !syncing && <span>提示：Ctrl / ⌘ + S 保存 · 同步后可在导图中生成练习题</span>}
      </footer>

      {showMapModes && <MindMapModeDialog initialMode={graph.tree ? mapMode : 'markmap'}
        onGenerate={handleGenerate} onCancel={() => setShowMapModes(false)} />}

      {editState && (
        <NodeEditDialog
          state={editState}
          busy={nodeBusy}
          onConfirm={async (label, summary) => {
                const result = await confirmEdit(label, summary)
                if (result?.documentVersion != null && result.documentContent != null) {
                  setContent(result.documentContent)
                  setVersion(result.documentVersion)
                  savedContentRef.current = result.documentContent
                }
              }}
          onCancel={closeEditDialog}
        />
      )}
    </>
  )
}
