import { useCallback, useState } from 'react'
import { Empty, LoadState, Notice, VehicleSelect } from '../components/UI'
import {
  monthRange,
  today,
  vehicleLabel,
  type Vehicle,
} from '../features/invoices/model'
import {
  getProfile,
  getSavedPeriods,
  loadPeriod,
} from '../features/statements/api'
import { StatementEditor } from '../features/statements/StatementEditor'
import type { StatementMode } from '../features/statements/export'
import { formatPeriodDate } from '../features/statements/format'
import {
  validatePeriod,
  type Period,
  type Profile,
} from '../features/statements/model'
import { useLoad, useOnline } from '../lib/hooks'
import { message } from '../lib/supabase'

function initialPeriod(): Period {
  const month = today().slice(0, 7)
  const [period_from, nextMonth] = monthRange(month)
  const [year, next] = nextMonth.split('-').map(Number)
  return {
    vehicle_id: '',
    period_from,
    period_to: today(new Date(year, next - 1, 0)),
  }
}

function periodKey(period: Period) {
  return [period.vehicle_id, period.period_from, period.period_to].join('/')
}

function OpenPeriod({
  period,
  vehicle,
  profile,
  user,
  mode,
  setMode,
  onSaved,
  managed,
}: {
  period: Period
  vehicle: Vehicle
  profile: Profile
  user: string
  mode: StatementMode
  setMode: (mode: StatementMode) => void
  onSaved: () => void
  managed: boolean
}) {
  const loader = useCallback(() => loadPeriod(user, period), [user, period])
  const { data, error, loading, reload } = useLoad(loader)
  return (
    <>
      <LoadState loading={loading} error={error} retry={reload} />
      {data && !loading && (
        <StatementEditor
          data={data}
          period={period}
          vehicle={vehicle}
          profile={profile}
          user={user}
          mode={mode}
          setMode={setMode}
          onSaved={onSaved}
          managed={managed}
          onRemoved={() => {
            reload()
            onSaved()
          }}
        />
      )}
    </>
  )
}

export function Statements({
  user,
  vehicles,
  managed = false,
}: {
  user: string
  vehicles?: Vehicle[]
  managed?: boolean
}) {
  const [selection, setSelection] = useState(initialPeriod)
  const [opened, setOpened] = useState<Period>()
  const [mode, setMode] = useState<StatementMode>('voucher')
  const [selectionError, setSelectionError] = useState('')
  const [savedMonth, setSavedMonth] = useState('')
  const online = useOnline()
  const profileLoader = useCallback(() => getProfile(user), [user])
  const savedLoader = useCallback(() => getSavedPeriods(user), [user])
  const profile = useLoad(profileLoader)
  const saved = useLoad(savedLoader)
  const openedVehicle = vehicles?.find(({ id }) => id === opened?.vehicle_id)
  const savedPeriods = (saved.data ?? []).filter(
    (period) =>
      !managed ||
      ((!savedMonth || period.period_to.startsWith(savedMonth)) &&
        (!selection.vehicle_id || period.vehicle_id === selection.vehicle_id)),
  )

  function editSelection(period: Period) {
    setSelection(period)
    setSelectionError('')
  }

  function openPeriod(period: Period, type: StatementMode) {
    try {
      validatePeriod(period)
      editSelection(period)
      setOpened({ ...period })
      setMode(type)
    } catch (err) {
      setSelectionError(message(err))
    }
  }

  return (
    <>
      <header className="page-head">
        {managed ? <h2>Bảng kê</h2> : <h1>Bảng kê</h1>}
      </header>
      <LoadState
        loading={profile.loading}
        error={profile.error}
        retry={profile.reload}
      />
      {vehicles?.length === 0 && (
        <section className="panel">
          <Empty title="Chưa có xe để lập bảng kê" />
        </section>
      )}
      {!!vehicles?.length && profile.data && (
        <section className="panel stack">
          <form
            className="stack"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              openPeriod(selection, mode)
            }}
          >
            <h2>Chọn kỳ lập bảng kê</h2>
            <div className="form-grid">
              <VehicleSelect
                vehicles={vehicles}
                value={selection.vehicle_id}
                empty="Chọn biển số xe"
                label="Xe"
                onChange={(vehicle_id) =>
                  editSelection({ ...selection, vehicle_id })
                }
              />
              <label>
                Từ ngày
                <input
                  type="date"
                  value={selection.period_from}
                  onChange={(event) =>
                    editSelection({
                      ...selection,
                      period_from: event.target.value,
                    })
                  }
                />
              </label>
              <label>
                Đến ngày
                <input
                  type="date"
                  value={selection.period_to}
                  onChange={(event) =>
                    editSelection({
                      ...selection,
                      period_to: event.target.value,
                    })
                  }
                />
              </label>
            </div>
            {selectionError && <Notice error>{selectionError}</Notice>}
            <div className="actions">
              <button className="primary" disabled={!online}>
                Mở kỳ
              </button>
            </div>
          </form>
          <LoadState
            loading={saved.loading && !saved.data}
            error={saved.error}
            retry={saved.reload}
          />
          {managed && (
            <label>
              Tháng kết thúc kỳ đã lưu
              <input
                type="month"
                value={savedMonth}
                onChange={(event) => setSavedMonth(event.target.value)}
              />
            </label>
          )}
          {managed && saved.data && !savedPeriods.length && (
            <p className="muted">Chưa có bảng kê khai đã lưu phù hợp.</p>
          )}
          {savedPeriods.length > 0 && (
            <label>
              Mở bảng kê khai đã lưu
              <select
                value=""
                disabled={!online}
                onChange={(event) => {
                  const period = savedPeriods.find(
                    (item) => periodKey(item) === event.target.value,
                  )
                  if (period) openPeriod(period, 'declaration')
                }}
              >
                <option value="" disabled>
                  Chọn xe và kỳ đã lưu
                </option>
                {savedPeriods.map((period) => (
                  <option key={periodKey(period)} value={periodKey(period)}>
                    {vehicleLabel(
                      vehicles.find(({ id }) => id === period.vehicle_id),
                    )}{' '}
                    · {formatPeriodDate(period.period_from)} –{' '}
                    {formatPeriodDate(period.period_to)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>
      )}
      {opened &&
        periodKey(selection) === periodKey(opened) &&
        openedVehicle &&
        profile.data && (
          <OpenPeriod
            key={periodKey(opened)}
            user={user}
            period={opened}
            vehicle={openedVehicle}
            profile={profile.data}
            mode={mode}
            setMode={setMode}
            onSaved={saved.reload}
            managed={managed}
          />
        )}
    </>
  )
}
