import { useState } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'

export type MindMapMode = 'markmap' | 'flow'

interface Props {
  initialMode: MindMapMode
  onGenerate: (mode: MindMapMode) => void
  onCancel: () => void
}

export function MindMapModeDialog({ initialMode, onGenerate, onCancel }: Props) {
  const [mode, setMode] = useState(initialMode)
  const dialogRef = useDialogFocus(onCancel)

  return (
    <div className="modal-mask" onClick={onCancel}>
      <div ref={dialogRef} className="modal-card map-mode-dialog" role="dialog" aria-modal="true"
        aria-labelledby="map-mode-title" aria-describedby="map-mode-description" tabIndex={-1}
        onClick={(event) => event.stopPropagation()}>
        <div className="map-mode-heading">
          <span className="section-kicker">按这次的学习任务来选择</span>
          <h2 id="map-mode-title">你想怎样整理这篇笔记？</h2>
          <p id="map-mode-description">快速看原文结构，或让 AI 提炼后再编辑。生成后仍可切换查看形式。</p>
        </div>
        <fieldset className="map-mode-options">
          <legend className="sr-only">选择导图生成方式</legend>
          <label className={`map-mode-option ${mode === 'markmap' ? 'is-selected' : ''}`}>
            <div className="map-mode-option-title">
              <input type="radio" name="mindmap-mode" value="markmap" checked={mode === 'markmap'}
                onChange={() => setMode('markmap')} />
              <strong>Markmap 快速导图</strong><span className="map-mode-badge">0 Token</span>
            </div>
            <p>保留原文结构，边写边看，适合梳理大纲与课堂展示。</p>
            <dl>
              <div><dt>速度</dt><dd>本地生成，通常很快；大文档布局会稍慢。</dd></div>
              <div><dt>编辑</dt><dd>修改左侧笔记即更新；不能直接拖动或改名节点。</dd></div>
              <div><dt>内容</dt><dd>标题和列表形成分支，段落保留为节点备注，不自动概括。</dd></div>
              <div><dt>用量</dt><dd>不调用模型，无需 API Key；生成和导出均不消耗 Token。</dd></div>
            </dl>
          </label>
          <label className={`map-mode-option ${mode === 'flow' ? 'is-selected' : ''}`}>
            <div className="map-mode-option-title">
              <input type="radio" name="mindmap-mode" value="flow" checked={mode === 'flow'}
                onChange={() => setMode('flow')} />
              <strong>AI 归纳 · 可编辑导图</strong><span className="map-mode-badge">可编辑</span>
            </div>
            <span className="map-mode-engine">React Flow ＋ ELK</span>
            <p>提炼段落要点，再手动整理节点，适合知识复习与后续练习。</p>
            <dl>
              <div><dt>速度</dt><dd>需等待模型和布局；长文通常更慢，取决于模型响应。</dd></div>
              <div><dt>编辑</dt><dd>可增删、改名、写摘要和拖拽节点，保存手动布局。</dd></div>
              <div><dt>内容</dt><dd>标题和列表按规则处理，普通段落由 AI 归纳；要点需核对。</dd></div>
              <div><dt>用量</dt><dd>AI 归纳消耗 Token；纯标题、列表可不调用模型。编辑与导出不额外调用模型。</dd></div>
            </dl>
          </label>
        </fieldset>
        <p className="map-mode-footnote">显示组件本身不消耗 Token。Markmap 始终按当前笔记生成；生成练习题会另行调用模型。</p>
        <div className="modal-actions">
          <button type="button" onClick={onCancel}>取消</button>
          <button type="button" className="primary" onClick={() => onGenerate(mode)}>
            {mode === 'markmap' ? '生成 Markmap · 0 Token' : '生成可编辑导图'}
          </button>
        </div>
      </div>
    </div>
  )
}
