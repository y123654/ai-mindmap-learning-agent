import { useState } from 'react'
import { SettingsView } from '../components/home/SettingsView'
import { ModelSettingsPanel } from '../components/settings/ModelSettingsPanel'
import { ModelUsagePanel } from '../components/settings/ModelUsagePanel'
import { useAuthStore } from '../stores/authStore'

export function SettingsPage() {
  const user = useAuthStore(state => state.user)
  const logout = useAuthStore(state => state.logout)
  const [section, setSection] = useState<'models' | 'usage' | 'account'>('models')
  return <main className="page-workspace"><section className="page-view model-settings-page">
    <div className="page-title-row"><div><span className="section-kicker">学习空间设置</span><h2>模型与账号</h2><p>连接你习惯的模型，了解每一次学习背后的用量。</p></div></div>
    <nav className="settings-section-nav" aria-label="设置分区">
      <button aria-current={section === 'models' ? 'page' : undefined} className={section === 'models' ? 'active' : ''} onClick={() => setSection('models')}>模型设置</button>
      <button aria-current={section === 'usage' ? 'page' : undefined} className={section === 'usage' ? 'active' : ''} onClick={() => setSection('usage')}>模型用量</button>
      <button aria-current={section === 'account' ? 'page' : undefined} className={section === 'account' ? 'active' : ''} onClick={() => setSection('account')}>账号与指南</button>
    </nav>
    {section === 'models' && <ModelSettingsPanel />}
    {section === 'usage' && <ModelUsagePanel />}
    {section === 'account' && user && <SettingsView user={user} onLogout={logout} />}
  </section></main>
}
