# Kitchen Order Display Challenge

## What You're Building
Imagine you're in a busy restaurant kitchen. Orders are coming in fast, and the kitchen staff need to see what to cook.
You're going to build the digital display that shows all the orders. Think of it as the modern version of paper tickets hanging on a kitchen rail.

The challenge has two phases:

1. **Phase 1:** build the display in React, using mock data.
2. **Phase 2:** build a Node.js API on top of a SQLite database, and connect your display to it.

## The Scenario
- The display is a tablet mounted on the kitchen wall
- Cooks are standing several feet away while cooking
- Their hands are usually messy or full
- They need to quickly see what orders to make

## Project Structure
```
├── src/                    # React frontend (Phase 1)
├── server/                 # Node.js backend (Phase 2)
```

## Getting Started

You need Node.js 18 or newer.

1. Clone the repository
2. In the project root, run `npm install`, then `npm run dev` to open the display on http://localhost:3000
3. In the `server` folder, run `npm install`, then `npm run dev` to start the API on http://localhost:3001

Always start the server from inside the `server` folder. You need to restart it after each change.

## Phase 1: Build the Display

Open `src/App.tsx`. This is where you start. Use the mock orders in `src/mockData.ts`.

### Part 1: Show the Orders
Each order should show:
- The order number (like "Order #101")
- What type it is (dine-in, takeout, or delivery)
- How long ago it came in (like "5 mins ago")

### Part 2: Display the Food Items
For each order, show:
- What food items they ordered
- How many of each item
- Any special requests (like "No pickles" or "Extra cheese")
- **IMPORTANT**: If there are allergy warnings, make them super obvious!

### Part 3: Update Order Status
- Add a way for kitchen staff to move an order from new, to in progress, to ready
- Remember, they have messy hands, so keep it simple!
- When an order is ready, it should move out of the way

### Part 4: Make It Kitchen-Friendly
- The text needs to be HUGE (readable from across the kitchen)
- Use colors that are easy to see
- Keep the design clean and organized
- Think about what's most important for a busy cook to see first

### What's Already Set Up For You
- **types.ts** - Defines what an order looks like in TypeScript
- **mockData.ts** - Fake orders to display (like a pretend database)
- **utils.ts** - Helper functions you might find useful
- **Tailwind CSS** - For styling (includes extra-large text sizes)

## Phase 2: Build the API and Connect It

Now replace the mock data with a real backend.

1. Build the API endpoints in `server/server.js`: one to list the orders, and one to update an order's status
2. Add a small service layer in the frontend (for example `src/services/api.ts`) that calls your endpoints
3. Update your display to load and update orders through that service instead of the mock data

### Helpful Info
- The API should return orders in the shape defined in `src/types.ts`
- The database has two tables: `orders` and `order_items`
- The database connection is already set up in `server.js`, and the database already contains sample orders

## Helpful Hints

- Start simple! First just display the orders on screen
- Then add the details for each order
- Then add the status buttons
- Don't forget about those allergy warnings
- Test your display by standing back from your screen
- In Phase 2, check each endpoint in the browser or with curl before you connect the display

Good luck!


## API Reference

| Request | Body | Success | Errors |
|---|---|---|---|
| `GET /api/orders` | none | `200` with all orders, oldest first, in the `Order` shape from `src/types.ts` | `500` |
| `PATCH /api/orders/:id/status` | `{ "status": "preparing" }` | `200` with the updated order | `400` invalid input, `404` unknown order, `409` step not allowed, `500` |

Orders only move one step at a time: `pending` → `preparing` → `ready`. Errors look like `{ "error": "message" }`.

Run the API tests with `npm test` in the `server` folder. They use a temporary database, not `kitchen.db`.

This is a local development app. It has no login or access control, and the API only listens on localhost.
