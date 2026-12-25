import { FormEvent, useState } from 'react'
import { useAuthStore } from '../stores/authStore'

type Mode = 'login' | 'register'

export function LoginPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [major, setMajor] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [validationError, setValidationError] = useState('')
  const { submitting, error, login, register, clearError } = useAuthStore()

  const switchMode = (next: Mode) => {
    setMode(next)
    setValidationError('')
    clearError()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setValidationError('')
    if (username.trim().length < 3) {
      setValidationError('账号去除首尾空格后至少需要 3 个字符。')
      return
    }
    if (mode === 'register' && password !== confirmPassword) {
      setValidationError('两次输入的密码不一致，请检查。')
      return
    }
    if (mode === 'register' && !major.trim()) {
      setValidationError('请填写你的专业。')
      return
    }
    if (mode === 'login') {
      await login({ username: username.trim(), password })
      return
    }
    await register({
      username: username.trim(),
      password,
      confirmPassword,
      major: major.trim()
    })
  }

  return (
    <main className="auth-page">
      <section className="auth-story" aria-label="知序学习空间介绍">
        <span className="section-kicker">知序 / STUDY NOTES</span>
        <h2>让每一页笔记，<br />成为真正的理解。</h2>
        <p>整理课程知识，连接思维脉络。<br />从记录到练习，让学习有迹可循。</p>
        <div className="auth-map" aria-hidden="true"><span className="auth-map-root">我的课程笔记</span><div><span>知识结构</span><span>随堂练习</span><span>追问与理解</span></div></div>
        <span className="auth-story-foot">记录所学 · 连接所知 · 温故知新</span>
      </section>
      <section className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">AI</div>
          <div>
            <h1>{mode === 'login' ? '欢迎回来' : '开启你的学习空间'}</h1>
            <p>{mode === 'login' ? '登录知序，继续上一次的思考。' : '创建账号，开始整理课程知识。'}</p>
          </div>
        </div>

        <div className="auth-tabs" role="group" aria-label="登录或注册">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            aria-pressed={mode === 'login'}
            disabled={submitting}
            onClick={() => switchMode('login')}
          >
            登录
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            aria-pressed={mode === 'register'}
            disabled={submitting}
            onClick={() => switchMode('register')}
          >
            注册
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            <span>账号</span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="3-64 个字符"
              autoComplete="username"
              required
              minLength={3}
              maxLength={64}
            />
          </label>

          <label>
            <span>密码</span>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="至少 6 位"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              minLength={6}
              maxLength={64}
            />
          </label>
          <button className="password-toggle" type="button" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? '隐藏密码' : '显示密码'}</button>

          {mode === 'register' && (
            <>
              <label>
                <span>确认密码</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  maxLength={64}
                />
              </label>
              <label>
                <span>专业</span>
                <input
                  value={major}
                  onChange={(event) => setMajor(event.target.value)}
                  placeholder="例如：计算机科学与技术"
                  required
                  maxLength={128}
                />
              </label>
            </>
          )}

          {(validationError || error) && <div className="auth-error" role="alert">{validationError || error}</div>}

          <button className="primary auth-submit" type="submit" disabled={submitting}>
            {submitting ? '请稍候...' : mode === 'login' ? '登录' : '注册并登录'}
          </button>
        </form>

        <p className="auth-note">
          {mode === 'login'
            ? '还没有账号？点击上方“注册”创建。'
            : '专业信息用于完善个人资料，笔记与练习按账号独立保存。'}
        </p>
      </section>
    </main>
  )
}
