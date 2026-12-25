import CodeMirror from '@uiw/react-codemirror'
import { markdown } from '@codemirror/lang-markdown'

interface MarkdownEditorProps {
  value: string
  onChange: (value: string) => void
  editable?: boolean
}

export function MarkdownEditor({ value, onChange, editable = true }: MarkdownEditorProps) {
  return (
    <div className={`editor-wrap ${editable ? '' : 'is-locked'}`}>
      <CodeMirror
        value={value}
        height="100%"
        editable={editable}
        placeholder="从一个 # 标题开始，记录你的课程知识…"
        onCreateEditor={(view) => view.contentDOM.setAttribute('aria-label', 'Markdown 笔记正文')}
        extensions={[markdown()]}
        onChange={onChange}
      />
    </div>
  )
}
