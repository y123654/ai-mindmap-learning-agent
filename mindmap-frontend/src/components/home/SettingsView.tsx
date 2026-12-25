import type { UserProfile } from '../../types/auth'

export function SettingsView({ user, onLogout }: { user: UserProfile; onLogout: () => void }) {
  return (
    <section className="page-view settings-page">
      <div className="page-title-row"><div><span className="section-kicker">学习空间偏好</span><h2>账号与使用指南</h2><p>了解资料如何保存，以及如何更好地使用你的学习空间。</p></div></div>
      <div className="settings-grid">
        <article className="settings-card settings-account-card">
          <h3>个人账号</h3>
          <div className="settings-account-row"><span>账号</span><strong>{user.username}</strong></div>
          <div className="settings-account-row"><span>专业</span><strong>{user.major}</strong></div>
          <button className="settings-logout-btn" type="button" onClick={onLogout}>退出登录</button>
        </article>
        <article className="settings-card"><h3>笔记与草稿</h3><p>点击“保存笔记”或使用 Ctrl / ⌘ + S 将笔记保存到服务器。未保存的草稿会在当前浏览器标签页暂存；重要内容建议及时保存或导出。</p></article>
        <article className="settings-card"><h3>从笔记到导图</h3><p>编写 Markdown 标题、列表与正文，再点击“同步到思维导图”。同步会先保存笔记；完成后可展开分支、编辑节点或导出导图。</p></article>
        <article className="settings-card"><h3>导入 PDF 课件</h3><p>在“笔记记录”中导入文字版 PDF，支持 20 MB 以内、最多 100 页。检查转换草稿后再创建笔记；扫描件暂不支持文字识别。</p></article>
        <article className="settings-card"><h3>练习与复习</h3><p>同步导图后，按知识节点生成单选题或简答题。复习测试按单选自动判分、简答自主评价的方式进行，切换页面可继续作答，刷新页面会重新开始。</p></article>
        <article className="settings-card"><h3>学习助手与资料来源</h3><p>围绕自己的笔记提问，并通过回答中的来源核对原文。AI 生成的回答和题目可能存在错误，重要知识点请结合课件与教材确认。</p></article>
      </div>
    </section>
  )
}
