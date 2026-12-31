import type { OrderItem as OrderItemData } from '../types'
import { isAllergyWarning } from '../utils'

interface OrderItemProps {
  item: OrderItemData
}

export function OrderItem({ item }: OrderItemProps) {
  const requests = [
    ...(item.modifiers ?? []),
    ...(item.specialInstructions ? [item.specialInstructions] : [])
  ]
  const allergies = requests.filter(isAllergyWarning)
  const otherRequests = requests.filter((request) => !isAllergyWarning(request))

  return (
    <li className="py-4">
      <div className="flex items-start gap-3 text-3xl font-bold leading-tight">
        <span className="shrink-0 rounded-lg bg-white px-2 text-black">{item.quantity}×</span>
        <span className="min-w-0 break-words">{item.name}</span>
      </div>

      {allergies.map((allergy, index) => (
        <div
          key={index}
          className="mt-3 flex items-start gap-3 rounded-lg border-4 border-white bg-red-700 p-3 text-white"
        >
          <span aria-hidden="true" className="text-4xl leading-none">⚠</span>
          <div className="min-w-0 break-words text-2xl font-bold leading-snug">
            <p className="text-3xl font-black">ALLERGY WARNING</p>
            <p>{allergy}</p>
          </div>
        </div>
      ))}

      {otherRequests.length > 0 && (
        <ul className="mt-2 space-y-1 border-l-4 border-yellow-200 pl-3 text-2xl font-semibold leading-snug text-yellow-200">
          {otherRequests.map((request, index) => (
            <li key={index} className="break-words">{request}</li>
          ))}
        </ul>
      )}
    </li>
  )
}
