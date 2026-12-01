import { useState } from 'react'
import type { BathRecord } from '../../../shared/document'
import { bathLimit, loadBaths, writeBaths } from './archive'

export function useBathArchive() {
  const [records, setRecords] = useState(loadBaths)
  const [error, setError] = useState('')
  function commit(next: BathRecord[]) {
    try {
      writeBaths(next)
      setRecords(next)
      setError('')
      return true
    } catch {
      setError('浏览器空间不足，请先移除一条同槽记录。')
      return false
    }
  }
  return {
    records,
    error,
    save: (record: Omit<BathRecord, 'id' | 'date' | 'title'>, title: string) => {
      if (records.length >= bathLimit) {
        setError(`同槽记录已满（${bathLimit} 条），请先移除一条。`)
        return false
      }
      const next = { ...record, id: crypto.randomUUID(), date: new Date().toISOString(), title: title.trim() || '同槽对照' }
      return commit([next, ...records])
    },
    remove: (id: string) => commit(records.filter(record => record.id !== id)),
  }
}
