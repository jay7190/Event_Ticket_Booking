# Event Ticket Booking System (StagePass)

A full-stack Event Ticket Booking System built using **Test-Driven Development (Red-Green-Refactor)** and **SOLID** architectural principles. Users can register, sign in with JWT authentication, browse and search upcoming events, select pass tiers (Gold, Platinum, Diamond, Fan Pit), book tickets safely under concurrent load, download PDF passes with unique QR codes, and cancel upcoming bookings. Admins manage events, seats, orders, and gate scanner accounts, while venue gate staff validate single-use QR passes at entry.

---

## Tech Stack

### Backend
- **Framework**: Python 3.14, Django 6.1, Django REST Framework (DRF)
- **Authentication**: JWT via `djangorestframework-simplejwt` (`access` + `refresh` rotation support)
- **Database**: PostgreSQL (`psycopg[binary]`)
- **WSGI Server**: `waitress` (multi-threaded local/Windows concurrency) & Django dev server
- **API Documentation**: OpenAPI / Swagger UI via `drf-spectacular` (`/api/docs`)
- **Configuration**: `python-decouple`
- **Testing & Coverage**: `pytest`, `pytest-django`, `pytest-cov`, `freezegun`

### Frontend
- **Framework**: React 19, Vite 6, React Router v7
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`)
- **HTTP Client**: Axios (JWT request interceptor + single-flight `401` token refresh queue)
- **QR & PDF Passes**: `qrcode.react` (unique QR pass generation), `jsqr` + native `BarcodeDetector` (camera/photo/manual gate scanning), client-side PDF generation
- **Testing**: Vitest 3, React Testing Library

---

## Architecture Highlights

- **Services Layer (SOLID / SRP)**: Views in `accounts/views.py`, `events/views.py`, and `bookings/views.py` handle HTTP parsing, permissions, throttling, and serialization; domain rules and transactions live in `accounts/services.py`, `events/services.py`, and `bookings/services.py`.
- **Concurrency Safety**: Ticket booking (`book_tickets`), seat allocation (`add_seats`), booking cancellation (`cancel_booking`), and single-use gate QR verification (`verify_ticket_qr`) execute inside `transaction.atomic()` with PostgreSQL row-level locks (`select_for_update()`) to prevent overselling, double-refunds, or duplicate gate entries.
- **Price & Pass Snapshotting**: Every `Booking` stores `total_price` (`unit_price * tickets`), `pass_name`, and `seating_location` at booking time so later price updates do not alter historical records.
- **Per-Ticket QR Lifecycle**: Each booked seat generates an individual `Ticket` (`SP-XXXXX-YY-ZZZZZZ`). Cancelling a booking deactivates all issued ticket QR codes (`is_active=False`), and scanning a ticket once marks it `is_checked_in=True` with scanner and timestamp audit logs.
- **Consistent Error Contract**: `config/exceptions.py` normalizes DRF errors (`400`, `401`, `403`, `404`, `409`, `429`) to `{"error": "<clear message>"}`.
- **Scoped Auth Throttling**: `accounts/throttles.py` separates `auth_register`, `auth_login` (`(IP, username)` keyed so shared Wi-Fi/NAT visitors do not lock each other out), and `auth_refresh` scopes.

---

## How to Download & Run Locally (Step-by-Step)

### Prerequisites
- **Git** (or download the ZIP directly from GitHub)
- **Python `3.12+`** (tested on `3.14.8`)
- **PostgreSQL `16+`** (tested on PostgreSQL `18`, running on port `5432`)
- **Node.js `20+`** and **`npm`**

---

### Step 1: Download the Project

**Option A — Clone with Git (Recommended):**
```bash
git clone https://github.com/jay7190/Event_Ticket_Booking.git
cd Event_Ticket_Booking
```

**Option B — Download ZIP:**
1. Open `https://github.com/jay7190/Event_Ticket_Booking`.
2. Click **Code -> Download ZIP**, extract the folder, and open a terminal inside `Event_Ticket_Booking`.

---

### Step 2: Create the PostgreSQL Database

Open **pgAdmin 4** or `psql` and create an empty database named `ticket_booking`:

```sql
CREATE DATABASE ticket_booking;
```

> Ensure your PostgreSQL user (e.g. `postgres`) has `CREATEDB` privilege if you plan to run `pytest` (so `pytest-django` can create and drop the temporary test database).

---

### Step 3: Set Up & Run the Backend (Django + PostgreSQL)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

**macOS / Linux (`bash`):**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` and set your PostgreSQL password (`DB_PASSWORD`), Django secret key, and demo seed passwords:

```ini
DJANGO_SECRET_KEY=replace-with-a-long-random-secret
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1

DB_NAME=ticket_booking
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_HOST=127.0.0.1
DB_PORT=5432

SEED_ADMIN_USERNAME=admin
SEED_ADMIN_EMAIL=admin@stagepass.local
SEED_ADMIN_PASSWORD=AdminPass123!

SEED_USER_USERNAME=demo_user
SEED_USER_EMAIL=user@stagepass.local
SEED_USER_PASSWORD=DemoPass123!

SEED_SCANNER_USERNAME=scanner
SEED_SCANNER_EMAIL=scanner@stagepass.local
SEED_SCANNER_PASSWORD=ScannerPass123!
```

Now apply database migrations, seed the 3 demo accounts and 12 upcoming events, and start the backend on port `8000`:

```bash
python manage.py migrate
python manage.py seed_demo

# Option A: Django development server
python manage.py runserver 0.0.0.0:8000

# Option B: Multi-threaded Waitress server (recommended for concurrent bookings)
waitress-serve --host=0.0.0.0 --port=8000 --threads=32 --backlog=1024 config.wsgi:application
```

- Backend API base URL: `http://localhost:8000/api`
- Interactive Swagger API Docs: `http://localhost:8000/api/docs`

*(If you prefer creating your own admin user manually, run `python manage.py createsuperuser`.)*

---

### Step 4: Set Up & Run the Frontend (React + Vite)

Open a **second terminal** in the repository root:

**Windows (PowerShell):**
```powershell
cd frontend
npm install --include=optional
Copy-Item .env.example .env
npm run dev
```

**macOS / Linux (`bash`):**
```bash
cd frontend
npm install --include=optional
cp .env.example .env
npm run dev
```

`frontend/.env.example` already points `VITE_API_BASE_URL` to `http://localhost:8000/api`.
Open **http://localhost:5173** in your browser.

> *(Optional)* If you run the backend on another port (e.g. `9000`), set `VITE_API_BASE_URL=/api` and `VITE_PROXY_TARGET=http://127.0.0.1:9000` inside `frontend/.env` so Vite proxies `/api` requests automatically.

---

### Step 5: Log In & Test All Roles (Demo Credentials)

Once `python manage.py seed_demo` has run with the `backend/.env` values above (or if `SEED_*` vars are omitted in `.env`), sign in at **http://localhost:5173/login** using any of these accounts:

| Role | Username | Email | Password | Portal / Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Standard User** | `demo_user` | `user@stagepass.local` | `DemoPass123!` | Browse/search events, book passes, view QR PDFs, cancel bookings (`/`, `/bookings`) |
| **Admin (`is_staff=True`)** | `admin` | `admin@stagepass.local` | `AdminPass123!` | Full event CRUD, add seats, view orders, scan audit, create scanners (`/admin`, `/scanner`) |
| **Gate Scanner (`scanner` group)** | `scanner` | `scanner@stagepass.local` | `ScannerPass123!` | Dedicated venue QR scanner portal (`/scanner`, no access to `/admin`) |

You can also register a brand-new buyer account directly at **http://localhost:5173/register**.

---

## Running Tests & Coverage

### Backend (`pytest` + `pytest-cov`)

From `backend/` (with `.venv` activated and PostgreSQL running):

```powershell
# Run full test suite with terminal coverage report (configured in pytest.ini)
pytest -v

# Run tests with explicit missing-lines report
pytest --cov --cov-report=term-missing

# Generate browsable HTML coverage report (saved to backend/htmlcov/index.html)
pytest --cov --cov-report=term-missing --cov-report=html
```

### Frontend (`Vitest` + Production Build)

From `frontend/`:

```powershell
# Run React Testing Library + Vitest suite
npm test

# Build production bundle
npm run build
```

---

## API Endpoint Summary

All protected endpoints expect `Authorization: Bearer <access_token>`. Error responses return `{"error": "<clear message>"}`. Interactive OpenAPI docs are available at `GET /api/docs`.

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a standard user (`username`, `email`, `password`) |
| `POST` | `/api/auth/login` | Public | Obtain `access` and `refresh` JWT tokens |
| `POST` | `/api/auth/refresh` | Public | Refresh an expired `access` token |
| `GET` | `/api/auth/me` | Authenticated | Return current user profile and `is_staff` |
| `GET/POST` | `/api/auth/scanners` | Admin (`is_staff`) | List or create venue gate scanner accounts |
| `GET` | `/api/events` | Authenticated | List upcoming events (`date_time > now`) |
| `GET` | `/api/events/search` | Authenticated | Search by `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price`, `sort` |
| `GET` | `/api/events/:id` | Authenticated | Retrieve single event details |
| `POST` | `/api/events` | Admin (`is_staff`) | Create a new event (unique `code`, optional pass tiers) |
| `PUT` | `/api/events/:id` | Admin (`is_staff`) | Update an event's details |
| `DELETE` | `/api/events/:id` | Admin (`is_staff`) | Delete an event |
| `POST` | `/api/events/:id/add-seats` | Admin (`is_staff`) | Add seats (`{"seats": 50}`, optional `pass_id`) atomically |
| `POST` | `/api/events/:id/book` | Authenticated | Book tickets (`{"tickets": 2, "mobile_number": "...", "pass_id": ...}`) atomically |
| `GET` | `/api/bookings/me` | Authenticated | View logged-in user's bookings (newest first) |
| `GET` | `/api/bookings` | Admin (`is_staff`) | List all buyer orders with issued ticket codes |
| `POST` | `/api/bookings/:id/cancel` | Authenticated (Owner) | Cancel an upcoming booking, return seats, and deactivate QR passes |
| `POST` | `/api/tickets/verify` | Scanner / Admin | Verify and admit a ticket QR code once (`409` on repeat or cancelled) |
| `GET` | `/api/tickets/attendance` | Admin (`is_staff`) | View sold vs. entered totals and gate scan audit logs |

---

## Screenshots

### 1. Login Page
![Login Page](docs/screenshots/login.png)

### 2. Upcoming Events Hero, Search & Filter Dashboard
![Events Dashboard](docs/screenshots/events.png)

### 3. Book Tickets Modal (Pass Tiers & Mobile Validation)
![Book Tickets](docs/screenshots/booking.png)

### 4. Digital Ticket Pass with Unique QR Code & PDF Download
![Digital Ticket Pass](docs/screenshots/ticket-pass.png)

### 5. My Bookings & Upcoming Cancellation
![My Bookings](docs/screenshots/my-bookings.png)

### 6. Admin Dashboard (Events, Seats, Orders & Attendance)
![Admin Dashboard](docs/screenshots/admin.png)

### 7. Dedicated QR Ticket Gate Scanner
![QR Gate Scanner](docs/screenshots/scanner.png)

---

## Test Report

### Backend Test & Coverage Report (`pytest -v --reuse-db`)

```text
=============================== tests coverage ================================
_______________ coverage: platform win32, python 3.14.8-final-0 _______________

Name                                      Stmts   Miss  Cover   Missing
-----------------------------------------------------------------------
accounts\__init__.py                          0      0   100%
accounts\admin.py                             1      1     0%   1
accounts\apps.py                              3      0   100%
accounts\models.py                            1      0   100%
accounts\serializers.py                      27      0   100%
accounts\services.py                         29      3    90%   32-33, 47
accounts\throttles.py                        11      0   100%
accounts\urls.py                              3      0   100%
accounts\views.py                            47      2    96%   67-68
bookings\__init__.py                          0      0   100%
bookings\admin.py                             0      0   100%
bookings\apps.py                              3      0   100%
bookings\models.py                           37      2    95%   48, 84
bookings\serializers.py                      89      0   100%
bookings\services.py                        126      8    94%   29, 40-41, 108, 110, 150, 158-159
bookings\urls.py                              3      0   100%
bookings\views.py                            50      0   100%
config\exceptions.py                         28      3    89%   22, 28, 37
config\permissions.py                        13      1    92%   24
config\validators.py                          5      1    80%   7
events\__init__.py                            0      0   100%
events\admin.py                               0      0   100%
events\apps.py                                3      0   100%
events\management\__init__.py                 0      0   100%
events\management\commands\__init__.py        0      0   100%
events\management\commands\seed_demo.py      56      0   100%
events\models.py                             33      2    94%   34, 64
events\serializers.py                        59      2    97%   25, 31
events\services.py                          114     13    89%   30-31, 48, 107-112, 127-128, 161-162
events\urls.py                                3      0   100%
events\views.py                              65      0   100%
-----------------------------------------------------------------------
TOTAL                                       809     38    95%
======================= 127 passed in 222.47s (0:03:42) =======================
```

- **Backend Total**: **`127 passed`**, **`95%` statement coverage** across `809` statements (PostgreSQL test DB).

### Frontend Test Report (`npm test` / Vitest)

```text
 ✓ src/pages/AdminPage.test.jsx (2 tests)
 ✓ src/pages/AuthPages.test.jsx (2 tests)
 ✓ src/pages/EventsPage.test.jsx (10 tests)
 ✓ src/components/TicketPassModal.test.jsx (2 tests)
 ✓ src/pages/MyBookingsPage.test.jsx (1 test)
 ✓ src/pages/ScannerPage.test.jsx (1 test)

 Test Files  6 passed (6)
      Tests  18 passed (18)
```

- **Frontend Total**: **`6` test files passed, `18` tests passed**; `npm run build` passes cleanly.
- **20-Visitor Concurrent HTTP Verification (`http://127.0.0.1:5173/api` -> Vite -> Waitress -> PostgreSQL)**:
  - `20` distinct visitors logged in simultaneously from the same IP: `20 / 20` `200 OK`
  - `20` visitors racing for `10` seats simultaneously: `10` `201 Created`, `10` `400 Bad Request`, `0` `500`s, `seats_available = 0`, `10` unique QR codes
  - `20` visitors booking `25` seats simultaneously: `20 / 20` `201 Created`, `seats_available = 5`, `20` unique QR codes

---

## My AI Usage

Raw, unedited AI session logs for this assessment are included in [prompts/antigravity-session-transcript.jsonl](prompts/antigravity-session-transcript.jsonl) (with local database/secret credentials redacted).

### AI Tools Used
- **Antigravity (Google DeepMind / Gemini)**: Interactive coding assistant used across backend TDD cycles, PostgreSQL concurrency verification, React/Tailwind UI implementation, debugging, and documentation.

### How I Used Them
- **Project Scaffolding & Configuration**: Generated the Django project layout (`config`, `accounts`, `events`, `bookings`), DRF + SimpleJWT settings, `python-decouple` `.env` setup, `pytest.ini`, and the Vite + React + Tailwind CSS frontend structure.
- **Strict TDD Workflow (Red-Green-Refactor)**: Asked the assistant to write failing `pytest` test cases first (e.g., auth registration/login validation, event CRUD and search filters, booking atomicity, frozen-time boundary tests, and cancellation rules), verify failures, implement minimal service-layer code to turn tests green, and then refactor shared helpers (`config/exceptions.py`, `config/validators.py`) without altering behavior.
- **Concurrency, Security & Load Debugging**: Verified `transaction.atomic()` + `select_for_update()` locking with multi-threaded tests (`test_concurrent_bookings_cannot_oversell_last_seats`), separated per-scope and `(IP, username)` login throttling (`accounts/throttles.py`), and switched local serving from single-queue `runserver` to `waitress` after a 20-visitor burst test exposed `ECONNREFUSED` drops under Vite proxy load.
- **Frontend UX & Extended Pass Features**: Built responsive Tailwind pages, Axios single-flight JWT refresh interceptors, multi-tier passes (Gold/Platinum/Diamond/Fan Pit), unique QR pass rendering, client-side PDF generation, and the dedicated Gate QR Scanner (`qrDecoder.js` + `ScannerPage.jsx`).

### Reflection on AI Impact
- **What worked well**: AI dramatically sped up boilerplate setup, test matrix authoring (boundary/parametrized inputs), and systematic full-stack auditing across API contracts and React components.
- **Where human review & live testing were essential**: Running real multi-visitor stress tests and testing actual QR pass scanning exposed issues that static code reading missed—such as `manage.py runserver` socket queue drops under 20 concurrent proxy connections, shared `"auth"` throttle lockouts across `/register` and `/login`, overly dense JSON QR payloads failing camera/photo decoding, and deployment environment constraints (encoding `requirements.txt` as UTF-16 on Windows). Reviewing every diff and running live end-to-end checks ensured the final behavior matched requirements.
