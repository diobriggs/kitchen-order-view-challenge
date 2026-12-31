import { useEffect, useState } from 'react'
import clsx from 'clsx'
import type { Order } from '../types'
import { getStatusColor, getStatusLabel, getTimeSince } from '../utils'
import { OrderItem } from './OrderItem'

/** How long the button stays locked after a status change, so a double tap cannot skip a step. */
const DOUBLE_TAP_LOCK_MS = 1000

const ORDER_TYPE_LABELS: Record<Order['orderType'], string> = {
  'dine-in': 'Dine-in',
  takeout: 'Takeout',
  delivery: 'Delivery'
}

interface OrderCardProps {
  order: Order
  isUpdating: boolean
  updateError: string | null
  onAdvance: (order: Order) => void
}

export function OrderCard({ order, isUpdating, updateError, onAdvance }: OrderCardProps) {
  const [unlockedStatus, setUnlockedStatus] = useState(order.status)
  const isLocked = unlockedStatus !== order.status

  useEffect(() => {
    const timer = setTimeout(() => setUnlockedStatus(order.status), DOUBLE_TAP_LOCK_MS)
    return () => clearTimeout(timer)
  }, [order.status])

  const isNew = order.status === 'pending'
  const destination = [
    ORDER_TYPE_LABELS[order.orderType],
    order.tableNumber && `Table ${order.tableNumber}`,
    order.customerName
  ].filter(Boolean).join(' · ')

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-slate-800 text-white">
      <header className={clsx('p-4', getStatusColor(order.status))}>
        <p className="text-2xl font-black uppercase">{getStatusLabel(order.status)}</p>
        <h2 className="break-words text-5xl font-black">Order #{order.orderNumber}</h2>
        <p className="mt-2 break-words text-2xl font-bold">{destination}</p>
        <p className="text-2xl font-bold">{getTimeSince(order.createdAt)}</p>
      </header>

      <ul className="flex-1 divide-y-2 divide-slate-600 px-4">
        {order.items.map((item, index) => (
          <OrderItem key={index} item={item} />
        ))}
      </ul>

      <div className="p-4">
        {updateError && (
          <p role="alert" className="mb-3 break-words rounded-lg bg-white p-3 text-2xl font-bold text-red-800">
            Not saved: {updateError}. Tap to try again.
          </p>
        )}
        <button
          type="button"
          onClick={() => onAdvance(order)}
          disabled={isUpdating || isLocked}
          className={clsx(
            'min-h-24 w-full rounded-xl px-4 text-3xl font-black text-white',
            'focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white',
            'disabled:cursor-not-allowed disabled:opacity-60',
            isNew ? 'bg-blue-700 active:bg-blue-900' : 'bg-green-700 active:bg-green-900'
          )}
        >
          {isUpdating ? 'Saving…' : isNew ? 'Start Cooking' : 'Mark as Ready'}
          <span className="sr-only"> for order {order.orderNumber}</span>
        </button>
      </div>
    </article>
  )
}
