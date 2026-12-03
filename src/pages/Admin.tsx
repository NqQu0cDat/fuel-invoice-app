import { useCallback, useState } from 'react'
import { Empty, LoadState } from '../components/UI'
import { Accounts } from '../features/admin/Accounts'
import { AuditLog } from '../features/admin/AuditLog'
import { getAdminUsers } from '../features/admin/api'
import { userLabel, type AdminUser } from '../features/admin/model'
import { getVehicles } from '../features/invoices/api'
import { useLoad } from '../lib/hooks'
import { Invoices } from './Invoices'
import { Settings } from './Settings'
import { Statements } from './Statements'
import { Vehicles } from './Vehicles'

function AccountData({ users }: { users: AdminUser[] }) {
  const [owner, setOwner] = useState('')
  const selected = users.find((user) => user.user_id === owner)
  return (
    <>
      <section className="panel stack">
        <h2>Dữ liệu người dùng</h2>
        <label>
          Người dùng
          <select
            value={selected?.user_id ?? ''}
            onChange={(event) => setOwner(event.target.value)}
          >
            <option value="">Chọn người dùng</option>
            {users.map((user) => (
              <option key={user.user_id} value={user.user_id}>
                {userLabel(user)}
              </option>
            ))}
          </select>
        </label>
      </section>
      {selected ? (
        <ManagedData key={owner} owner={owner} />
      ) : (
        <section className="panel">
          <Empty title="Chọn người dùng để xem dữ liệu" />
        </section>
      )}
    </>
  )
}

function ManagedData({ owner }: { owner: string }) {
  const [tab, setTab] = useState('invoices')
  const loader = useCallback(() => getVehicles(owner), [owner])
  const vehicles = useLoad(loader)
  const options = [
    ['invoices', 'Hóa đơn'],
    ['vehicles', 'Xe'],
    ['statements', 'Bảng kê'],
    ['profile', 'Hồ sơ'],
  ]
  return (
    <>
      <div
        className="segmented admin-tabs"
        role="group"
        aria-label="Loại dữ liệu"
      >
        {options.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <LoadState
        loading={vehicles.loading}
        error={vehicles.error}
        retry={vehicles.reload}
      />
      {tab === 'invoices' && (
        <Invoices
          managed
          user={owner}
          vehicles={vehicles.data}
          onSaved={vehicles.reload}
        />
      )}
      {tab === 'vehicles' && (
        <Vehicles managed vehicles={vehicles.data} onSaved={vehicles.reload} />
      )}
      {tab === 'statements' && (
        <Statements managed user={owner} vehicles={vehicles.data} />
      )}
      {tab === 'profile' && <Settings managed user={owner} />}
    </>
  )
}

export function Admin({ onChanged }: { onChanged: () => void }) {
  const [tab, setTab] = useState('users')
  const users = useLoad(getAdminUsers)
  const options = [
    ['users', 'Người dùng'],
    ['data', 'Dữ liệu'],
    ['audit', 'Nhật ký'],
  ]

  return (
    <>
      <header className="page-head">
        <h1>Quản trị</h1>
      </header>
      <div
        className="segmented admin-tabs"
        role="group"
        aria-label="Khu quản trị"
      >
        {options.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              if (key === 'data') users.reload()
              setTab(key)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <LoadState
        loading={users.loading}
        error={users.error}
        retry={users.reload}
      />
      {users.data && tab === 'users' && (
        <Accounts
          users={users.data}
          onChanged={() => {
            users.reload()
            onChanged()
          }}
        />
      )}
      {users.data && tab === 'data' && <AccountData users={users.data} />}
      {users.data && tab === 'audit' && <AuditLog users={users.data} />}
    </>
  )
}
