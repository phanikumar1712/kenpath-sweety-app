# Sweety — Blood Glucose Tracker

A small web app where a diabetes patient records up to 4 blood glucose
readings a day and views daily and monthly reports. Built as the Kenpath
Junior Full Stack Developer hiring assignment.

- **Backend:** Node.js + Express API, PostgreSQL, JWT auth, bcrypt password hashing
- **Frontend:** React (Vite), plain CSS

## Features

1. **Sign up and log in** — register with name, email and password, then log
   in. Passwords are stored hashed with bcrypt, never in plain text. After
   login, a user only ever sees their own readings.
2. **Readings (add, view, edit, delete)** — each reading has a date, a time
   slot and a value in mg/dl. The 4 slots are Morning (fasting), After
   breakfast, After lunch, After dinner. Validation (enforced server-side,
   with the same messages shown in the UI):
   - Value required: "Please enter a glucose value."
   - Value must be a whole number between 40 and 600: "Value must be between 40 and 600 mg/dl."
   - Only one reading per slot per day: "You already have an After lunch reading for this date."
   - Maximum 4 readings per day: "You can add only 4 readings per day."
   - Date cannot be in the future: "Date cannot be in the future."
3. **Reports** — for a selected date, three reports: Daily (the selected
   date, listing each reading with its slot), Month-to-date (1st of the month
   to the selected date) and Monthly (the whole previous month). Each shows
   the highest, lowest and average reading (average rounded to 1 decimal)
   and the number of readings. Empty periods show a friendly empty state.

Bonus features included: pagination on `GET /readings` (`?page=1&limit=20`)
and a `docker-compose.yml` that starts PostgreSQL, the API and the client.

## Prerequisites

- Node.js 18+ and npm
- PostgreSQL 14+ running locally, **or** Docker with Compose (see below)

## Install

```bash
# from the project root
cd server && npm install
cd ../client && npm install
```

## Set up the database

Create a database and user (defaults match `.env.example`):

```bash
createdb sweety
# or, in psql:
# CREATE USER sweety WITH PASSWORD 'sweety';
# CREATE DATABASE sweety OWNER sweety;
```

Then copy the example env file and adjust if needed:

```bash
cp .env.example server/.env
# DATABASE_URL=postgres://sweety:sweety@localhost:5432/sweety
# JWT_SECRET=change-me-to-a-long-random-string
```

Tables are created automatically when the server starts. To load the demo
account and sample readings:

```bash
cd server && npm run seed
```

Demo login: **demo@sweety.app / Demo1234**

## Run

```bash
# Terminal 1 — API on http://localhost:4000
cd server && npm start

# Terminal 2 — frontend on http://localhost:5173
cd client && npm run dev
```

Or run everything with Docker Compose (starts Postgres, the API and the
client; the API creates the tables on first start):

```bash
docker compose up --build
# then open http://localhost:5173
# (seed the demo user with: docker compose exec api npm run seed)
```

## Tests

Backend API tests (auth, validation rules, reports, pagination) use Node's
built-in test runner. They need a PostgreSQL database — by default they use
`DATABASE_URL` if set, otherwise `postgres://sweety:sweety@localhost:5432/sweety_test`,
so create that database first (`createdb sweety_test`).

```bash
cd server && npm test
```

## API reference

All `/api/readings` and `/api/reports` routes require
`Authorization: Bearer <token>`.

| Method | Route | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | `{ name, email, password }` → `{ token, user }` |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| GET | `/api/readings?date=YYYY-MM-DD&page=1&limit=20` | List own readings (paginated) |
| POST | `/api/readings` | `{ date, slot, value }` → created reading |
| PUT | `/api/readings/:id` | Update date / slot / value |
| DELETE | `/api/readings/:id` | Delete a reading |
| GET | `/api/reports?date=YYYY-MM-DD` | Daily, month-to-date and previous-month reports |

## Notes

**Assumptions**

- A "day" is a calendar date as entered by the user; times are not tracked
  beyond the four named slots.
- Reports use the selected date's calendar month; "previous month" is the
  whole calendar month before it (e.g. selecting 15 Oct 2026 gives
  1 Sep – 30 Sep 2026).
- The 4-readings-per-day cap and the one-per-slot rule are enforced per user,
  per date, on the server (with a database unique constraint as a backstop).
- The demo user is fictional and exists only for trying the app locally.

**What I'd improve with more time**

- Charts: a line chart of readings over the month (e.g. Recharts).
- Frontend tests with React Testing Library for the reading form.
- Caching report results in Redis, cleared when a reading changes.
- A background job (BullMQ) for a daily reminder when a user has fewer
  than 4 readings.
- A doctor role that can view reports of assigned patients.
- Email verification and password reset for real accounts.
