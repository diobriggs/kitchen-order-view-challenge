import { useCallback, useEffect, useRef, useState } from 'react'
import { getOrders, updateOrderStatus } from './services/api'
import type { Order } from './types'
import { NEXT_STATUS } from './utils'

const POLL_INTERVAL_MS = 5000

interface UpdateFailure {
  message: string
  /** The status when the update failed. Once the order moves on, the failure no longer applies. */
  status: Order['status']
}

/** Loads orders from the API, keeps them fresh by polling, and saves status changes. */
export function useOrders() {
  /** null until the first successful load. */
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [updatingIds, setUpdatingIds] = useState<string[]>([])
  const [updateFailures, setUpdateFailures] = useState<Record<string, UpdateFailure>>({})

  const isMounted = useRef(false)
  /** Blocks a second tap immediately, before the disabled button has rendered. */
  const inFlightIds = useRef(new Set<string>())
  const pollTimer = useRef<ReturnType<typeof setTimeout>>()
  const activeLoad = useRef<AbortController>()
  /** Counts confirmed updates, so a list requested before one can be recognised as outdated. */
  const confirmedUpdates = useRef(0)

  /** Loads the list, then schedules the next load. Only one load is ever active. */
  const refresh = useCallback(async () => {
    clearTimeout(pollTimer.current)
    activeLoad.current?.abort()
    const load = new AbortController()
    activeLoad.current = load
    const updatesAtStart = confirmedUpdates.current

    try {
      const latest = await getOrders(load.signal)
      if (load.signal.aborted) return
      if (updatesAtStart === confirmedUpdates.current) setOrders(latest)
      setLoadError(null)
    } catch (error) {
      if (load.signal.aborted) return
      setLoadError((error as Error).message)
    }
    pollTimer.current = setTimeout(refresh, POLL_INTERVAL_MS)
  }, [])

  useEffect(() => {
    isMounted.current = true
    refresh()
    return () => {
      isMounted.current = false
      clearTimeout(pollTimer.current)
      activeLoad.current?.abort()
    }
  }, [refresh])

  /** Moves an order to its next status. The display changes only after the server confirms. */
  async function advanceOrder({ id, status }: Order) {
    const nextStatus = NEXT_STATUS[status]
    if (!nextStatus || inFlightIds.current.has(id)) return

    inFlightIds.current.add(id)
    setUpdatingIds((ids) => [...ids, id])
    setUpdateFailures(({ [id]: _cleared, ...others }) => others)
    try {
      const updated = await updateOrderStatus(id, nextStatus)
      confirmedUpdates.current += 1
      setOrders((current) => current?.map((order) => (order.id === id ? updated : order)) ?? null)
    } catch (error) {
      const message = (error as Error).message
      setUpdateFailures((failures) => ({ ...failures, [id]: { message, status } }))
      // The order may have changed elsewhere, or been saved without us hearing back.
      if (isMounted.current) refresh()
    } finally {
      inFlightIds.current.delete(id)
      setUpdatingIds((ids) => ids.filter((updatingId) => updatingId !== id))
    }
  }

  function getUpdateError({ id, status }: Order): string | null {
    const failure = updateFailures[id]
    return failure?.status === status ? failure.message : null
  }

  return { orders, loadError, updatingIds, advanceOrder, getUpdateError, refresh }
}
