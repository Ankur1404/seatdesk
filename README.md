# SeatDesk

SeatDesk is a seat-booking system for intercity bus travel. It uses a relational database to manage users, routes, trips, bookings and booking transactions.

The project is built in four parts, covering the database, booking API, algorithms and assistant layer, and browser client.

## Run

Clone the repository and move into the project directory:

```bash
git clone https://github.com/Ankur1404/seatdesk.git
cd seatdesk
```

Create and activate a virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

Install the dependencies:

```bash
pip install -r requirements.txt
```

Create the environment file and initialize the database:

```bash
cp .env.example .env
python load_seed.py
```

Start the API server:

```bash
uvicorn main:app --reload --port 8000
```

The API runs at `http://localhost:8000`. Its interactive documentation is available at `http://localhost:8000/docs`.

In a separate terminal, start the frontend:

```bash
python3 -m http.server 5500 --directory web
```

Open `http://localhost:5500` in your browser.

## Configuration

The application uses SQLite by default. The database connection can be configured through `DATABASE_URL` in the `.env` file.

The `.env` file contains the database connection, JWT settings, and LLM configuration.

```env
DATABASE_URL=sqlite:///./seatdesk.db
JWT_SECRET=seatdesk-development-secret-change-this-before-production-2026
JWT_EXPIRE_MINUTES=60
LLM_MODE=mock
GEMINI_API_KEY=
```

## Endpoint table

| Method and path | Who may call it | Success | Failure cases |
|---|---|---|---|
| `GET /health` | Anyone | 200 — API health status | — |
| `POST /auth/register` | Anyone | 201 — Access token | 400 — Email already registered; 422 — Invalid or missing fields, invalid password length |
| `POST /auth/login` | Anyone | 200 — Access token | 401 — Wrong email or password |
| `GET /auth/me` | Authenticated user | 200 — Current user profile | 401 — Missing, invalid or expired token |
| `GET /trips` | Anyone | 200 — Paginated trip list | 422 — Invalid query parameters |
| `GET /trips/{trip_id}` | Anyone | 200 — Trip details | 404 — Trip not found |
| `POST /bookings` | Passenger | 201 — Booking created with `held` status | 401 — Unauthenticated; 403 — Wrong role; 404 — Trip not found; 400 — Trip has departed or insufficient seats; 422 — Invalid request |
| `GET /bookings` | Passenger (own bookings), operator (all bookings) | 200 — Paginated booking list | 401 — Unauthenticated; 403 — Role not permitted; 422 — Invalid query parameters |
| `POST /bookings/{booking_id}/pay` | Booking owner (passenger) | 200 — Booking confirmed | 401 — Unauthenticated; 403 — Not the owner; 404 — Booking not found; 400 — Booking is not held |
| `PATCH /bookings/{booking_id}/status` | Operator, conductor | 200 — Booking status updated | 401 — Unauthenticated; 403 — Role not permitted; 404 — Booking not found; 400 — Invalid status transition; 422 — Invalid status value |
| `POST /bookings/{booking_id}/cancel` | Booking owner (passenger) | 200 — Booking cancelled with refund amount | 401 — Unauthenticated; 403 — Not the owner; 404 — Booking not found; 400 — Booking cannot be cancelled |
| `GET /operator/summary` | Operator | 200 — Revenue and booking summary | 401 — Unauthenticated; 403 — Role not permitted |
| `POST /operator/release-stale-holds` | Operator | 200 — Released booking count and IDs | 401 — Unauthenticated; 403 — Role not permitted |
| `GET /routes/{route_id}/timetable` | Anyone | 200 — Merged timetable | 404 — Route not found; 422 — Missing operator parameters |
| `POST /ai/search` | Anyone | 200 — Parsed query and matching trips | 422 — Invalid request; 502 — Empty or invalid model response |
| `GET /advisories/search` | Anyone | 200 — Ranked advisories | 422 — Invalid or missing query, or `top_k` outside 1–8 |

## Algorithms

The project implements the following algorithms in `algo.py` to support sorting, fare analysis, duplicate detection and budget-based pair searching.

### 1. Merge Two Sorted Lists — `merge_sorted()`

- **Approach:** Two-pointer technique.
- Maintains one pointer for each sorted input list.
- Compares the elements using the provided key and appends the smaller element to the result.
- When keys are equal, elements from the first list are placed first, preserving stable ordering.
- Appends any remaining elements after one list is exhausted.

**Time Complexity:** O(n + m)

**Space Complexity:** O(n + m), for the merged result.

### 2. Second-Highest Distinct Fare — `second_highest_fare()`

- **Approach:** Single-pass traversal.
- Maintains two variables: `largest` and `second`.
- Updates these values while traversing the fares once.
- Ignores duplicate occurrences of the highest fare.
- Returns the second-largest distinct fare, or `None` if fewer than two distinct fares exist.

**Time Complexity:** O(n)

**Space Complexity:** O(1)

### 3. Duplicate Booking Detection — `duplicate_bookings()`

- **Approach:** Hash map (dictionary).
- Uses `(passenger_id, trip_id)` as a composite key.
- Counts the occurrences of each passenger-trip pair using a dictionary.
- Returns the sorted pairs whose occurrence count is greater than one.

**Time Complexity:** O(n + u log u), where `u` is the number of distinct passenger-trip pairs.

**Space Complexity:** O(u)

### 4. Budget Pair Search — Nested Loops — `pairs_for_budget_nested()`

- **Approach:** Brute-force pair comparison.
- Uses two nested loops to examine every possible pair of distinct indices (`i < j`).
- Checks whether the sum of the two fares equals the given budget.
- Returns matching index pairs along with the total number of comparisons performed.

**Time Complexity:** O(n²)

**Space Complexity:** O(p), where `p` is the number of matching pairs.

### 5. Budget Pair Search — Hash Map — `pairs_for_budget_hashed()`

- **Approach:** Hash map lookup.
- Traverses the fares once while calculating the required complement (`budget - fare`).
- Uses a dictionary to store previously encountered fares and their indices.
- Finds matching pairs through complement lookups without comparing every possible pair.
- Handles repeated fare values and sorts the resulting index pairs before returning them.
- Returns matching index pairs along with the number of hash lookups performed.

**Time Complexity:** Expected O(n + p log p), including sorting the matching pairs.

**Space Complexity:** O(n + p), where `p` is the number of matching pairs.


## Verification log

### Part A — Seat-Inventory Database

**Seed loader**

Ran `python load_seed.py` twice. Both executions produced the expected output:

```text
loaded: users=20 routes=10 trips=50 bookings=110 ledger=102
loaded: users=20 routes=10 trips=50 bookings=110 ledger=102
```

**R1 — Route-wise booking summary**

```text
('Bengaluru', 'Chennai', 6, 24, 16440)
('Chennai', 'Bengaluru', 9, 21, 12230)
('Bengaluru', 'Hyderabad', 11, 27, 33070)
('Hyderabad', 'Bengaluru', 7, 21, 27900)
('Pune', 'Mumbai', 8, 21, 6620)
('Mumbai', 'Pune', 10, 29, 9730)
('Mumbai', 'Goa', 7, 17, 15450)
('Goa', 'Mumbai', 16, 38, 37440)
('Pune', 'Goa', 8, 24, 22100)
('Hyderabad', 'Pune', 10, 18, 14220)
```

**R2 — Bus types with total booking amount above 60000**

```text
('AC Seater', 67750)
('AC Sleeper', 70000)
```

**R3 — Trips without bookings**

```text
(13, 'Bengaluru', 'Hyderabad', 0)
(17, 'Hyderabad', 'Bengaluru', 0)
(20, 'Hyderabad', 'Bengaluru', 0)
(50, 'Hyderabad', 'Pune', 0)
```

**R4 — Held bookings before the cutoff**

```text
(8, '2026-12-01 08:40:00')
(11, '2026-12-01 08:02:00')
(14, '2026-12-01 08:34:00')
(25, '2026-12-01 08:02:00')
(28, '2026-12-01 08:07:00')
(58, '2026-12-01 08:41:00')
(63, '2026-12-01 08:44:00')
(78, '2026-12-01 08:29:00')
(104, '2026-12-01 08:36:00')
(105, '2026-12-01 08:09:00')
(106, '2026-12-01 08:20:00')
(107, '2026-12-01 08:21:00')
```

**R5 — Ledger summary**

```text
('charge', 90, 195670)
('refund', 12, 12965)
```

**R3 interpretation**

An INNER JOIN between `trips` and `bookings` returns 46 trips because four trips have no bookings. With a LEFT JOIN, those four trips still produce one row each, with NULL values for the booking columns. Therefore, `COUNT(*)` returns 1 for each of them, whereas `COUNT(b.id)` correctly returns 0.

### Part B — Additional verification

#### JWT tampering

- Modified the `sub` claim in a valid JWT from `"5"` to `"1004"` without resigning the token.
- Sent the modified token to `GET /auth/me`.
- **Actual result:** HTTP `401 Unauthorized`.
- **Response:** `{"detail":"Invalid or expired token"}`.
- **Conclusion:** The API correctly rejects a JWT whose payload has been tampered with.

#### CORS verification

**1. Allowed origin**

```bash
curl -i -X OPTIONS "http://127.0.0.1:8000/auth/me" \
  -H "Origin: http://localhost:5500" \
  -H "Access-Control-Request-Method: GET"
```

```http
HTTP/1.1 200 OK
date: Fri, 11 Dec 2026 12:45:46 GMT
server: uvicorn
vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers, Access-Control-Request-Private-Network
access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY
access-control-max-age: 600
access-control-allow-credentials: true
access-control-allow-origin: http://localhost:5500
content-length: 2
content-type: text/plain; charset=utf-8
x-process-time: 0.00017550005577504635

OK
```

**2. Disallowed origin**

```bash
curl -i -X OPTIONS "http://127.0.0.1:8000/auth/me" \
  -H "Origin: http://evil.test" \
  -H "Access-Control-Request-Method: GET"
```

```http
HTTP/1.1 400 Bad Request
date: Fri, 11 Dec 2026 12:46:20 GMT
server: uvicorn
vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers, Access-Control-Request-Private-Network
access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY
access-control-max-age: 600
access-control-allow-credentials: true
content-length: 22
content-type: text/plain; charset=utf-8
x-process-time: 0.00010304094757884741

Disallowed CORS origin
```

**Result:** The configured frontend origin (`http://localhost:5500`) receives HTTP 200 with the appropriate CORS headers. An unapproved origin (`http://evil.test`) receives HTTP 400 without an `access-control-allow-origin` header.

#### Booking creation and background notification

**1. Create a booking**

```bash
curl -i -X POST "http://127.0.0.1:8000/bookings" \
  -H "Authorization: Bearer YOUR_VALID_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "trip_id": 22,
    "seats": 1
  }'
```

**Actual response:**

```http
HTTP/1.1 201 Created
date: Fri, 11 Dec 2026 13:08:15 GMT
server: uvicorn
content-length: 118
content-type: application/json
vary: Origin
x-process-time: 0.004759125062264502

{"id":112,"trip_id":22,"passenger_id":5,"seats":1,"amount_inr":280,"status":"held","created_at":"2026-12-01 09:00:00"}
```

**2. Verify background notification**

```bash
tail -n 5 notifications.log
```

**Actual output:**

```text
booking 124: Booking created successfully
booking 125: Booking created successfully
booking 126: Booking created successfully
booking 111: Booking created successfully
booking 112: Booking created successfully
```

**Result:** The booking API returned HTTP `201 Created` with booking ID `112`, one seat, and an amount of ₹280. The background notification log subsequently recorded `booking 112: Booking created successfully`.

### Part C — Verification

#### 1. Combined operator timetable

**Endpoint:** `GET /routes/{route_id}/timetable`

**Request:**

```http
GET /routes/1/timetable?operator_a=Coastline%20Express&operator_b=Highway%20Kings
```

**Response:**

```json
[
  {
    "trip_id": 2,
    "operator": "Highway Kings",
    "departure_at": "2026-12-01 18:00:00"
  },
  {
    "trip_id": 3,
    "operator": "Coastline Express",
    "departure_at": "2026-12-02 06:15:00"
  },
  {
    "trip_id": 4,
    "operator": "Highway Kings",
    "departure_at": "2026-12-02 21:45:00"
  },
  {
    "trip_id": 5,
    "operator": "Coastline Express",
    "departure_at": "2026-12-03 10:00:00"
  }
]
```

**Result:** Trips from both operators were successfully merged and returned in chronological departure order.

#### 2. Natural-language trip search

**Endpoint:** `POST /ai/search`

**Test 2.1 — Route, fare and bus type**

Request:

```json
{
  "query": "Bengaluru to Chennai under 1000 AC"
}
```

Response:

```json
{
  "parsed": {
    "origin": "Bengaluru",
    "destination": "Chennai",
    "max_fare_inr": 1000,
    "bus_type": "AC Seater"
  },
  "total": 1,
  "trips": [
    {
      "id": 3,
      "origin": "Bengaluru",
      "destination": "Chennai",
      "operator": "Coastline Express",
      "departure_at": "2026-12-02 06:15:00",
      "bus_type": "AC Seater",
      "fare_inr": 690,
      "seats_left": 36
    }
  ]
}
```

**Result:** The natural-language query was parsed into the expected filters, and one matching trip was returned.

**Test 2.2 — Non-AC bus search**

Request:

```json
{
  "query": "Pune to Mumbai non-AC bus"
}
```

Response:

```json
{
  "parsed": {
    "origin": "Pune",
    "destination": "Mumbai",
    "max_fare_inr": null,
    "bus_type": "Non-AC Seater"
  },
  "total": 0,
  "trips": []
}
```

**Result:** The route and bus type were extracted correctly. No matching upcoming trips were found.

**Test 2.3 — Fare-only search**

Request:

```json
{
  "query": "Show buses under 500"
}
```

Response:

```json
{
  "parsed": {
    "origin": null,
    "destination": null,
    "max_fare_inr": 500,
    "bus_type": null
  },
  "total": 12,
  "trips": [
    {
      "id": 5,
      "origin": "Bengaluru",
      "destination": "Chennai",
      "operator": "Coastline Express",
      "departure_at": "2026-12-03 10:00:00",
      "bus_type": "Non-AC Seater",
      "fare_inr": 450,
      "seats_left": 36
    },
    {
      "id": 8,
      "origin": "Chennai",
      "destination": "Bengaluru",
      "operator": "Coastline Express",
      "departure_at": "2026-12-02 06:15:00",
      "bus_type": "Non-AC Seater",
      "fare_inr": 480,
      "seats_left": 38
    },
    {
      "id": 9,
      "origin": "Chennai",
      "destination": "Bengaluru",
      "operator": "Highway Kings",
      "departure_at": "2026-12-02 21:45:00",
      "bus_type": "Non-AC Seater",
      "fare_inr": 460,
      "seats_left": 42
    },
    {
      "id": 10,
      "origin": "Chennai",
      "destination": "Bengaluru",
      "operator": "Coastline Express",
      "departure_at": "2026-12-03 10:00:00",
      "bus_type": "Non-AC Seater",
      "fare_inr": 470,
      "seats_left": 38
    },
    {
      "id": 22,
      "origin": "Pune",
      "destination": "Mumbai",
      "operator": "Highway Kings",
      "departure_at": "2026-12-01 18:00:00",
      "bus_type": "AC Seater",
      "fare_inr": 280,
      "seats_left": 34
    }
  ]
}
```

**Result:** Twelve matching trips were found, and the API returned five results.

**Test 2.4 — Unsupported route**

Request:

```json
{
  "query": "Delhi to Jaipur"
}
```

**Response status:** `HTTP 502 Bad Gateway`

Response body:

```json
{
  "detail": "Unable to understand the trip request"
}
```

**Result:** An unsupported route produced the expected error response.

#### 3. Advisory search

**Endpoint:** `GET /advisories/search`

**Test 3.1 — Cancellation and refund policy**

Request:

```http
GET /advisories/search?q=cancellation%20refund%20policy&top_k=3
```

Response:

```json
[
  {
    "id": 1,
    "title": "Cancellation and refund policy",
    "score": 0.4851
  },
  {
    "id": 8,
    "title": "Delayed departure",
    "score": 0.1491
  },
  {
    "id": 3,
    "title": "Boarding time",
    "score": 0.1132
  }
]
```

**Test 3.2 — Luggage allowance**

Request:

```http
GET /advisories/search?q=luggage%20baggage%20weight%20allowance&top_k=3
```

Response:

```json
[
  {
    "id": 2,
    "title": "Luggage allowance",
    "score": 0.4629
  },
  {
    "id": 3,
    "title": "Boarding time",
    "score": 0.1961
  },
  {
    "id": 6,
    "title": "Rest stops",
    "score": 0.1179
  }
]
```

**Test 3.3 — Seat hold and payment**

Request:

```http
GET /advisories/search?q=seat%20hold%20payment%20timeout&top_k=3
```

Response:

```json
[
  {
    "id": 5,
    "title": "Seat hold timer",
    "score": 0.4811
  },
  {
    "id": 7,
    "title": "Child fares",
    "score": 0.2
  },
  {
    "id": 8,
    "title": "Delayed departure",
    "score": 0.1291
  }
]
```

**Result:** Relevant advisories were ranked by similarity score, with the most relevant advisory appearing first.

**Test 3.4 — Minimum query length validation**

Request:

```http
GET /advisories/search?q=ab&top_k=3
```

**Response status:** `HTTP 422 Unprocessable Entity`

Response body:

```json
{
  "detail": [
    {
      "type": "string_too_short",
      "loc": ["query", "q"],
      "msg": "String should have at least 3 characters",
      "input": "ab",
      "ctx": {
        "min_length": 3
      }
    }
  ]
}
```

**Result:** The API rejected a query shorter than the required three characters.

### Part D — Browser Client Verification (F1–F10)

| Checkpoint | Test | Actual result |
|---|---|---|
| F1 / W08 | Initial trip listing | HTTP 200; total 40; page 1; limit 10; IDs `[2, 3, 4, 5, 7, 8, 9, 10, 12, 13]`; 10 trip cards rendered; message `40 trips found`; `X-Process-Time` header present. |
| F2 | Search Pune to Goa | HTTP 200; total 4; IDs `[42, 43, 44, 45]`; 4 trip cards rendered; message `4 trips found`. |
| F3 | Invalid max-fare validation | Entered `seatdesk` and `0` as invalid max-fare values. Validation message displayed: `Max fare must be a positive whole number`. |
| F4 | Search with `max_fare=600` | HTTP 200; total 12; IDs `[5, 8, 9, 10, 22, 23, 24, 25, 27, 28]`; 10 trip cards rendered; message `12 trips found`. |
| F5 | Search for Delhi | HTTP 200; total 0; no trip cards rendered; empty state `No trips found`; message `0 trips found`. |
| F6 | Book while logged out | Authentication modal opened and displayed the selected Bengaluru → Chennai trip, 1 seat, ₹690. |
| F7 | Failed login | Invalid credentials displayed `Wrong email or password`. |
| F8 | Successful login | Passenger dashboard displayed after successful authentication, with the logged-in passenger profile and booking information. |
| F9 | Booking creation and checkout | Booking #111 was created with HELD status for Pune → Goa, 1 seat, amount ₹620. Checkout displayed the booking reference, trip details and fare summary. |
| F10 | DeskPay demo payment | Simulated payment succeeded. Booking #111 displayed backend status `CONFIRMED`, with amount ₹620. |