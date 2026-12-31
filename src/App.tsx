import { useEffect, useReducer, useRef } from 'react'
import { OrderCard } from './components/OrderCard'
import type { Order } from './types'
import { useOrders } from './useOrders'
import { getActiveOrders } from './utils'

const CLOCK_TICK_MS = 10_000
/** Taps this soon after cards move are ignored: they were aimed at the card that just left. */
const LAYOUT_SHIFT_GUARD_MS = 500

function App() {
  const { orders, loadError, updatingIds, advanceOrder, getUpdateError, refresh } = useOrders()
  const [, tickClock] = useReducer((ticks: number) => ticks + 1, 0)
  const layoutChangedAt = useRef(0)

  const activeOrders = getActiveOrders(orders ?? [])
  const activeIds = activeOrders.map((order) => order.id).join()

  // Re-render periodically so elapsed times stay current.
  useEffect(() => {
    const timer = setInterval(tickClock, CLOCK_TICK_MS)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    layoutChangedAt.current = Date.now()
  }, [activeIds])

  function handleAdvance(order: Order) {
    if (Date.now() - layoutChangedAt.current < LAYOUT_SHIFT_GUARD_MS) return
    advanceOrder(order)
  }

  return (
    <div className="min-h-screen bg-slate-950 p-4 text-white">
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6">
        <h1 className="text-4xl font-black">Kitchen Orders</h1>
        {orders && <p className="text-3xl font-bold">{activeOrders.length} active</p>}
      </header>

      {orders && loadError && (
        <p role="alert" className="mb-4 rounded-xl bg-white p-4 text-2xl font-bold text-red-800">
          ⚠ {loadError}. Orders may be out of date. Reconnecting automatically…
        </p>
      )}

      <main>
        {!orders ? (
          loadError ? (
            <div role="alert" className="py-24 text-center">
              <p className="text-6xl font-black">Cannot load orders</p>
              <p className="mt-4 text-3xl">{loadError}. Retrying automatically…</p>
              <button
                type="button"
                onClick={refresh}
                className="mt-8 min-h-24 rounded-xl bg-blue-700 px-12 text-3xl font-black active:bg-blue-900"
              >
                Try Again Now
              </button>
            </div>
          ) : (
            <p role="status" className="py-32 text-center text-5xl font-black">Loading orders…</p>
          )
        ) : activeOrders.length === 0 ? (
          <div className="py-32 text-center">
            <p className="text-6xl font-black">All caught up!</p>
            <p className="mt-4 text-3xl">No active orders. New orders will appear here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] items-start gap-6">
            {activeOrders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                isUpdating={updatingIds.includes(order.id)}
                updateError={getUpdateError(order)}
                onAdvance={handleAdvance}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

export default App
