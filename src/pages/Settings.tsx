import { useCallback, useState } from 'react'
import { LoadState, Notice } from '../components/UI'
import { getProfile, saveProfile } from '../features/statements/api'
import type { Profile } from '../features/statements/model'
import { useLoad, useOnline } from '../lib/hooks'
import { message, UserError } from '../lib/supabase'

function ProfileForm({ user, initial }: { user: string; initial: Profile }) {
  const [profile, setProfile] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const online = useOnline()
  const fields: { key: keyof Profile; label: string; autoComplete: string }[] =
    [
      { key: 'full_name', label: 'Tên lái xe', autoComplete: 'name' },
      {
        key: 'org_name',
        label: 'Tên công ty mặc định',
        autoComplete: 'organization',
      },
      {
        key: 'branch_name',
        label: 'Tên chi nhánh mặc định (tùy chọn)',
        autoComplete: 'off',
      },
    ]

  async function save() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const normalized = {
        full_name: profile.full_name.trim(),
        org_name: profile.org_name.trim(),
        branch_name: profile.branch_name.trim(),
      }
      if (!normalized.full_name)
        throw new UserError('Vui lòng nhập tên lái xe.')
      await saveProfile(user, normalized)
      setProfile(normalized)
      setNotice('Đã lưu hồ sơ.')
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="panel stack"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <h2>Hồ sơ lập bảng kê</h2>
      <fieldset className="form-grid" disabled={busy}>
        {fields.map(({ key, label, autoComplete }) => (
          <label key={key}>
            {label}
            <input
              value={profile[key]}
              autoComplete={autoComplete}
              onChange={(event) => {
                setProfile({ ...profile, [key]: event.target.value })
                setNotice('')
              }}
            />
          </label>
        ))}
      </fieldset>
      {error && <Notice error>{error}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      <div className="actions">
        <button className="primary" disabled={busy || !online}>
          {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
        </button>
      </div>
    </form>
  )
}

export function Settings({
  user,
  managed = false,
}: {
  user: string
  managed?: boolean
}) {
  const loader = useCallback(() => getProfile(user), [user])
  const { data, error, loading, reload } = useLoad(loader)
  return (
    <>
      <header className="page-head">
        {managed ? <h2>Hồ sơ người dùng</h2> : <h1>Cài đặt</h1>}
      </header>
      <LoadState loading={loading} error={error} retry={reload} />
      {data && <ProfileForm user={user} initial={data} />}
    </>
  )
}
