import type { Order } from './types'

/**
 * Formats a date string into a human-readable "time ago" format
 * @param dateString - ISO date string
 * @returns Formatted string like "2 mins ago", "Just now", etc.
 */
export function getTimeSince(dateString: string): string {
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return 'Time unknown'

  const now = new Date()
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)
  
  if (seconds < 60) return 'Just now'
  
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'} ago`
  
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

/**
 * Returns Tailwind classes for order status colors
 * @param status - Order status
 * @returns Tailwind class string for background and readable text color
 */
export function getStatusColor(status: string): string {
  const colors = {
    pending: 'bg-blue-700 text-white',
    preparing: 'bg-amber-400 text-black',
    ready: 'bg-green-700 text-white'
  }
  return colors[status as keyof typeof colors] || 'bg-gray-400 text-black'
}

/**
 * Returns a human-readable label for order status
 * @param status - Order status
 * @returns Formatted status label
 */
export function getStatusLabel(status: string): string {
  const labels = {
    pending: 'New Order',
    preparing: 'In Progress',
    ready: 'Ready for Pickup'
  }
  return labels[status as keyof typeof labels] || status
}

/** The only allowed forward step from each status. The server enforces the same rule. */
export const NEXT_STATUS: Record<Order['status'], Order['status'] | null> = {
  pending: 'preparing',
  preparing: 'ready',
  ready: null
}

/**
 * Detects allergy warnings. The data has no allergy field, so warnings only
 * exist as free text. Matching is deliberately broad: a false alarm is safer
 * than a missed allergy.
 */
export function isAllergyWarning(text: string): boolean {
  return /allerg|anaphyla|coeliac|celiac/i.test(text)
}

/** Active (not ready) orders, oldest first. Does not modify the input. */
export function getActiveOrders(orders: Order[]): Order[] {
  return orders
    .filter((order) => order.status !== 'ready')
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
}
