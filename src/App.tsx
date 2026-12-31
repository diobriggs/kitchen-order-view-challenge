import { orders } from './mockData'

function App() {
  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <h1 className="text-3xl font-bold mb-6">Kitchen Orders</h1>

      {/* Phase 1: build your order display here. Requirements are in README.md. */}
      <div>
        <p className="text-gray-600">
          {orders.length} mock orders are loaded. Start building your kitchen display!
        </p>
      </div>
    </div>
  )
}

export default App
