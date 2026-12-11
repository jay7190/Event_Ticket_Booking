# Event Ticket Booking System (StagePass)

A full-stack Event Ticket Booking System built using strict **Test-Driven Development (Red-Green-Refactor)** and **SOLID** architectural principles. Users can register, sign in with JWT authentication, browse and search upcoming events, book tickets safely under concurrent load, and cancel upcoming bookings. Admins can create, update, and delete events and allocate additional seats.

---

## Tech Stack

### Backend
- **Framework**: Python 3.14, Django 6.1, Django REST Framework (DRF)
- **Authentication**: JWT via `djangorestframework-simplejwt`
- **Database**: PostgreSQL (`psycopg[binary]`)
- **Configuration**: `python-decouple`
- **Testing & Coverage**: `pytest`, `pytest-django`, `pytest-cov`

### Frontend
- **Framework**: React 19, Vite 6, React Router v7
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`)
- **HTTP Client**: Axios (JWT request interceptor + `401` response handler)

---

## Architecture Highlights

- **Services Layer (SOLID / SRP)**: Views handle HTTP parsing, permissions, and serialization; domain rules and database transactions live in `events/services.py` and `bookings/services.py`.
- **Concurrency Safety**: Ticket booking (`book_tickets`), seat additions (`add_seats`), and cancellations (`cancel_booking`) run inside `transaction.atomic()` with PostgreSQL row-level locks (`select_for_update()`) to prevent overselling or double-refunding seats.
- **Price Snapshotting**: Every `Booking` stores `total_price = event.price * tickets` at booking time so later price updates do not alter historical records.
- **Consistent Error Contract**: `config/exceptions.py` normalizes API errors (`400`, `401`, `403`, `404`, `409`) to `{"error": "<clear message>"}`.

---

## Local Setup

### Prerequisites
- Python `3.12+` (tested on `3.14.8`)
- PostgreSQL `16+` (running locally on port `5432`)
- Node.js `20+` and `npm`

### 1. Backend Setup

```powershell
cd backend

# Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt
```

Create a PostgreSQL database (for example `ticket_booking`) and ensure your PostgreSQL user has `CREATEDB` privileges so `pytest-django` can create and tear down the test database.

Copy `backend/.env.example` to `backend/.env` and fill in your credentials:

```powershell
Copy-Item .env.example .env
```

Example `backend/.env`:

```ini
DJANGO_SECRET_KEY=replace-with-a-long-random-secret
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1

DB_NAME=ticket_booking
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_HOST=localhost
DB_PORT=5432
```

Run migrations, create an admin user (`is_staff=True`), and start the development server:

```powershell
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

The API will be available at `http://localhost:8000/api`.

### 2. Frontend Setup

```powershell
cd frontend

# Install dependencies (--include=optional ensures native bindings install cleanly on Windows)
npm install --include=optional

# Optional: configure API base URL (defaults to http://localhost:8000/api)
Copy-Item .env.example .env

# Start Vite dev server
npm run dev
```

The SPA will be available at `http://localhost:5173`.

Optional — seed demo admin/user accounts and 12 upcoming events:

```powershell
cd backend
python manage.py seed_demo
```

---

## Running Tests & Coverage

From `backend/` (with your virtual environment activated and `backend/.env` configured):

```powershell
# Run full test suite with terminal coverage report (configured in pytest.ini)
pytest -v

# Run tests with explicit terminal missing-lines report
pytest --cov --cov-report=term-missing

# Generate terminal + browsable HTML coverage report (saved to backend/htmlcov/index.html)
pytest --cov --cov-report=term-missing --cov-report=html
```

To build the frontend for production:

```powershell
cd frontend
npm run build
```

---

## API Endpoint Summary

All protected endpoints expect `Authorization: Bearer <access_token>`. Error responses use `{"error": "<clear message>"}`.

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a standard user (`username`, `email`, `password`) |
| `POST` | `/api/auth/login` | Public | Obtain `access` and `refresh` JWT tokens |
| `POST` | `/api/auth/refresh` | Public | Refresh an expired `access` token using a valid `refresh` token |
| `GET` | `/api/events` | Authenticated | List upcoming events (`date_time > now`) |
| `GET` | `/api/events/search` | Authenticated | Search by `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price` |
| `POST` | `/api/events` | Admin (`is_staff`) | Create a new event (unique `code`) |
| `PUT` | `/api/events/:id` | Admin (`is_staff`) | Update an event's details |
| `DELETE` | `/api/events/:id` | Admin (`is_staff`) | Delete an event |
| `POST` | `/api/events/:id/add-seats` | Admin (`is_staff`) | Add seats (`{"seats": 50}`) atomically |
| `POST` | `/api/events/:id/book` | Authenticated | Book tickets (`{"tickets": 2}`) atomically |
| `GET` | `/api/bookings/me` | Authenticated | View logged-in user's bookings (newest first) |
| `POST` | `/api/bookings/:id/cancel` | Authenticated (Owner) | Cancel an upcoming booking and return seats |

---

## Screenshots

> Add screenshots of your finished application here before submission (e.g., store images in `docs/screenshots/`).

- **Login & Registration**: `![Login Page](docs/screenshots/login.png)`
- **Upcoming Events & Search**: `![Events Dashboard](docs/screenshots/events.png)`
- **Booking Modal & Confirmation**: `![Book Tickets](docs/screenshots/booking.png)`
- **My Bookings & Cancellation**: `![My Bookings](docs/screenshots/my-bookings.png)`
- **Admin Dashboard**: `![Admin Dashboard](docs/screenshots/admin.png)`

---

## Test Report

> Paste the final `pytest --cov --cov-report=term-missing` output or link to a saved test report / `htmlcov` screenshot here before submission.

```text
[Paste pytest -v --cov output here after running against PostgreSQL]
```

- **Total Tests**: `<XX passed>`
- **Line Coverage**: `<XX%>`

---

## My AI Usage

> Replace the placeholders below with your actual tools, prompts/workflows, and personal reflection. Remember to also export raw, unedited AI session logs into `prompts/` at the repository root and include `Co-authored-by:` trailers on AI-assisted commits.

### AI Tools Used
- **[Tool Name, e.g., Antigravity / Gemini / GitHub Copilot]**: `<Version or role in your workflow>`

### How I Used Them
- **Project Scaffolding & Configuration**: `<Describe how you used AI to set up Django, DRF, SimpleJWT, PostgreSQL config, pytest, and Vite/Tailwind.>`
- **Strict TDD (Red-Green-Refactor)**: `<Describe how you drove test cases first in RED, requested minimal implementations in GREEN, and reviewed/cleaned up code in REFACTOR.>`
- **Concurrency & Architecture Decisions**: `<Describe how you validated row-level locking with select_for_update(), service-layer separation, and consistent error formatting.>`
- **Frontend UI & Accessibility**: `<Describe how AI helped scaffold auth forms, Axios interceptors, toast notifications, skeleton loaders, and responsive Tailwind layouts.>`

### Reflection on AI Impact
- **What worked well**: `<e.g., Faster boilerplate setup, catching edge cases like concurrent double-cancellation and 401 redirect loops on login.>`
- **Where human review was essential**: `<e.g., Verifying strict Red-Green-Refactor order, confirming PostgreSQL credentials/migrations, reviewing test assertions and actual behavior.>`
- **Key takeaway**: `<Summarize how AI accelerated your workflow while you retained ownership of design, tests, and code quality.>`
