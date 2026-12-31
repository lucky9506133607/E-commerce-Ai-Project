# How to Run This Project

Exploratory QA app — an AI test-session tool for **Shopify** and **WordPress** sites.
It has two parts: a **server** (Express API, port 3001) and a **client** (React + Vite, port 5173).

## Prerequisites
- **Node.js 18+** and npm installed → check with `node -v`

## Steps

### 1. Start the backend (server)
Open a terminal:
```bash
cd server
npm install
npm run dev
```
You should see: `Server running on http://localhost:3001`

### 2. Start the frontend (client)
Open a **second** terminal:
```bash
cd client
npm install
npm run dev
```
You should see: `Local: http://localhost:5173/`

### 3. Open the app
Go to **http://localhost:5173** in your browser.
Register a new account, then choose **Shopify** or **WordPress**, enter a site URL, and run a test session.

## Notes
- Keep **both** terminals running at the same time.
- The client talks to the server through a proxy (`/api` → `localhost:3001`), so no extra config is needed.
- `server/.env` holds SMTP settings — only needed if you use the "forgot password" email feature. Fill in real Gmail credentials there if you want that to work; otherwise the app runs fine without it.
- App data is stored in `server/data.json`.

## Running the Playwright tests (optional)
From the project root:
```bash
npm install
npx playwright install
npm test
```
