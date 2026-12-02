import { useCallback, useEffect, useState } from 'react'
import { message } from './supabase'
export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const refresh = () => setOnline(navigator.onLine)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    return () => {
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
    }
  }, [])
  return online
}
export function useLoad<T>(loader: () => Promise<T>) {
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const [result, setResult] = useState<{
    loader: typeof loader
    version: number
    data?: T
    error?: string
  }>()
  useEffect(() => {
    let active = true
    loader()
      .then((data) => {
        if (active) setResult({ loader, version, data })
      })
      .catch((err) => {
        if (active) setResult({ loader, version, error: message(err) })
      })
    return () => {
      active = false
    }
  }, [loader, version])
  const current =
    result?.loader === loader && result.version === version ? result : undefined
  return {
    data: result?.loader === loader ? result.data : undefined,
    error: current?.error,
    loading: !current,
    reload,
  }
}
