# UrTicket Backend (Java 21 · Spring Boot 3 · PostgreSQL)

REST API for the UrTicket movie ticket frontend in the folder above.
Prices are in Myanmar Kyat (KS), matching the frontend.

## Run it

You need **Java 21**, **Maven**, and **PostgreSQL** (or Docker).

```bash
cd backend
docker compose up -d          # PostgreSQL on localhost:5432 (user/password/db: urticket)
mvn spring-boot:run           # API on http://localhost:8081
```

Without Docker, create the databases yourself:

```sql
CREATE USER urticket WITH PASSWORD 'urticket';
CREATE DATABASE urticket OWNER urticket;
CREATE DATABASE urticket_test OWNER urticket;  -- only needed for tests
```

On the first start, Flyway creates the tables and loads demo data (6 movies, 3 theaters,
food items, showtimes for the next 3 days). An admin account is created too:

| Email                  | Password      |
|------------------------|---------------|
| `admin@urticket.local` | `Admin@12345` |

Change it with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, and set your own `JWT_SECRET`
(32+ characters) before deploying anywhere.

### Tests

```bash
mvn test
```

The 20 integration tests start the whole app against the real `urticket_test` database,
covering login, permissions, pricing, showtime overlap, the full booking/cancel flow,
12 users racing for the same seat (exactly one wins), QR tickets and check-in, emails,
password reset, reviews, promo codes, the loyalty reward, and UrBank (paying, refunds,
cancelling at the bank, seat holds expiring, not enough money, PIN lockout, top-ups).

### Paying with UrBank (TEST MODE)

UrBank is a **pretend bank** built into this backend, so the whole payment flow can be tried
without real money. It sits behind a `PaymentGateway` interface, so a real KBZPay/WavePay
adapter can replace it later without touching the booking code.

1. `POST /api/bookings` saves the booking as `PENDING_PAYMENT`, **holds the seats for 10 minutes**
   (`BOOKING_HOLD_MINUTES`), and creates an UrBank payment. The response has `paymentReference`.
2. The website sends the customer to `/bank/pay/{paymentReference}`. They pay with phone + 6-digit PIN.
3. In the **same database transaction** as the money moving, the booking becomes `CONFIRMED` / `PAID`
   and the confirmation email is queued. If confirming fails, the payment is rolled back too.
4. Not paid in time? A job (every 15 s) marks the booking `EXPIRED` and releases the seats.
   Cancelled at the bank? The booking is `CANCELLED` / `VOIDED`.
5. Cancelling a paid booking **refunds** the money to the customer's UrBank account.

Demo accounts (created on first start, PIN `123456` for all):

| Phone | Name | Test money |
|---|---|---|
| `09111111111` | Aung Aung | 500,000 KS |
| `09222222222` | Mya Mya | 10,000 KS (to see "not enough money") |
| `09333333333` | Kyaw Kyaw | 2,000,000 KS |

Three wrong PINs lock an account for 5 minutes. Online banking at `/bank` shows the balance and
statement, and has an "Add 100,000 KS test money" button.

| | Method & path | Notes |
|---|---|---|
| 🌐 | `GET /api/bank/payments/{ref}` | Amount, merchant, status, seconds left |
| 🌐 | `POST /api/bank/payments/{ref}/pay` | `{phone, pin}` → receipt. 400 wrong PIN, 402 not enough money, 409 already paid, 410 expired/cancelled, 423 locked |
| 🌐 | `POST /api/bank/payments/{ref}/cancel` | Customer cancels at the bank |
| 🌐 | `POST /api/bank/account` | `{phone, pin}` → balance + last 50 transactions |
| 🌐 | `POST /api/bank/account/top-up` | `{phone, pin, amount}` (TEST MODE, max 1,000,000) |

Money safety: account rows are locked in id order before moving money (no deadlocks), the payment
row is locked before paying/cancelling/expiring/refunding (no double payments), and the database
refuses a negative balance (`CHECK (balance >= 0)`).

### API docs (Swagger)

Open **http://localhost:8081/swagger-ui.html**. Call `POST /api/auth/login`, copy the `token`,
click **Authorize**, paste it, and you can try every endpoint from the browser.

### Email

Without settings, emails (booking confirmations, password-reset links) are **printed to the
backend log**, so you can test everything locally. To send real email, set:

| Variable | Example (Gmail) |
|---|---|
| `SPRING_MAIL_HOST` | `smtp.gmail.com` |
| `SPRING_MAIL_PORT` | `587` |
| `SPRING_MAIL_USERNAME` | `you@gmail.com` |
| `SPRING_MAIL_PASSWORD` | a Gmail **App Password** (not your normal password) |
| `MAIL_FROM` | `UrTicket <you@gmail.com>` |
| `FRONTEND_URL` | where the website runs, used in reset links (default `http://localhost:8080`) |

Emails are sent in the background after the booking is saved, so a slow or broken mail
server never slows down or breaks a booking.

## Settings (environment variables)

| Variable | Default |
|---|---|
| `PORT` | `8081` (the frontend dev server uses 8080) |
| `DB_URL` | `jdbc:postgresql://localhost:5432/urticket` |
| `DB_USERNAME` / `DB_PASSWORD` | `urticket` / `urticket` |
| `JWT_SECRET` | dev-only value, **change it** |
| `JWT_EXPIRATION_MINUTES` | `1440` (1 day) |
| `CORS_ORIGINS` | `http://localhost:8080,http://localhost:5173` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_USERNAME` | see above |
| `FRONTEND_URL`, `MAIL_FROM`, `SPRING_MAIL_*` | see Email above |
| `BOOKING_HOLD_MINUTES` | `10`: how long seats are held while paying |

## Auth

`POST /api/auth/login` returns `{ token, expiresInSeconds, user }`.
Send the token on later requests:

```
Authorization: Bearer <token>
```

Roles: `USER` (customers) and `ADMIN`. 🌐 = public, 👤 = any logged-in user, 🔑 = admin only.

## Endpoints

### Auth & profile
| | Method & path | Body / notes |
|---|---|---|
| 🌐 | `POST /api/auth/register` | `{username, email, password}` (password 8+ chars) |
| 🌐 | `POST /api/auth/login` | `{email, password}` |
| 👤 | `GET /api/users/me` | |
| 👤 | `PUT /api/users/me` | `{username, phone, currentPassword?, newPassword?}` |
| 🔑 | `POST /api/admin/users` | Add another admin: `{username, email, password}` |
| 🌐 | `POST /api/auth/forgot-password` | `{email}`: emails a reset link (always answers 204) |
| 🌐 | `POST /api/auth/reset-password` | `{token, newPassword}`: link works once, for 30 minutes |
| 👤 | `GET /api/users/me/loyalty` | Stamps, rewards available (5 watched = 1 free seat) |

### Movies
| | Method & path | Notes |
|---|---|---|
| 🌐 | `GET /api/movies?status=&genre=&q=` | status: `NOW_SHOWING`, `COMING_SOON`, `ENDED`; q searches titles |
| 🌐 | `GET /api/movies/{id}` | |
| 🔑 | `POST /api/movies`, `PUT /api/movies/{id}` | `{title, durationMinutes, status, genre?, rating? (0–5), releaseDate?, director?, cast?, language?, trailerUrl?, posterUrl?, description?}` |
| 🔑 | `DELETE /api/movies/{id}` | Fails with 409 if it has showtimes; set status `ENDED` instead |

### Theaters & seat pricing
Seats are a grid: rows A, B, C… (no I) × seats per row. The first `premiumRows` rows are
PREMIUM, then `regularRows` REGULAR, then `economyRows` ECONOMY, the rest BASIC.

| | Method & path | Notes |
|---|---|---|
| 🌐 | `GET /api/theaters`, `GET /api/theaters/{id}` | |
| 🌐 | `GET /api/theaters/{id}/seats` | Every seat with tier and price |
| 🔑 | `POST /api/theaters`, `PUT /api/theaters/{id}` | `{name, location, rowCount, seatsPerRow, premiumRows, regularRows, economyRows, pricing:{premium, regular, economy, basic}, facilities:["2D","3D","IMAX"], status}` |
| 🔑 | `PUT /api/theaters/{id}/pricing` | `{premium, regular, economy, basic}` |

### Showtimes
| | Method & path | Notes |
|---|---|---|
| 🌐 | `GET /api/showtimes?movieId=&theaterId=&date=2026-12-20` | No date → next 14 days |
| 🌐 | `GET /api/showtimes/{id}` | Includes `seatsAvailable`, `minPrice` |
| 🌐 | `GET /api/showtimes/{id}/seats` | **Seat picker**: each seat's label, tier, price, `AVAILABLE`/`BOOKED` |
| 🔑 | `POST /api/showtimes`, `PUT /api/showtimes/{id}` | `{movieId, theaterId, startsAt:"2026-12-20T19:00:00", format:"2D"}`; rejects overlaps (movie length + 15 min cleanup) and formats the theater lacks |
| 🔑 | `DELETE /api/showtimes/{id}` | Cancels (keeps booking history) |

### Food
| | Method & path | Notes |
|---|---|---|
| 🌐 | `GET /api/food?all=false` | Admins pass `all=true` to include hidden items |
| 🔑 | `POST /api/food`, `PUT /api/food/{id}`, `DELETE /api/food/{id}` | `{name, category, price, description?, image?, available?}` |

### Bookings
| | Method & path | Notes |
|---|---|---|
| 👤 | `POST /api/bookings/quote` | Same body as below; returns the price with discounts, saves nothing |
| 👤 | `POST /api/bookings` | `{showtimeId, seats:["C5","C6"], food:[{foodId:1, quantity:2}], promoCode?, useLoyaltyReward?}` (max 10 seats). 409 if a seat is taken. Returns `PENDING_PAYMENT` + `paymentReference` (or `CONFIRMED` if the total is 0) |
| 👤 | `GET /api/bookings/{code}/qr` | The ticket's QR code (PNG) |
| 👤 | `GET /api/bookings/me` | Your bookings, newest first |
| 👤 | `GET /api/bookings/{code}` | Your own (admins: any) |
| 👤 | `POST /api/bookings/{code}/cancel` | Before showtime starts; frees the seats |
| 🔑 | `GET /api/admin/bookings?status=&showtimeId=&page=0&size=20` | Paged |
| 🔑 | `GET /api/admin/stats` | Dashboard numbers: totals, revenue for the last 7 days, top 5 movies |
| 🔑 | `POST /api/admin/check-in` | `{code}`: lets the ticket in once. Refused if cancelled, already used, more than 2 h early, or the show has ended |

### Reviews
| | Method & path | Notes |
|---|---|---|
| 🌐 | `GET /api/movies/{id}/reviews` | Average, count, list |
| 👤 | `GET /api/movies/{id}/reviews/me` | `{canReview, reason, myReview}` |
| 👤 | `PUT /api/movies/{id}/reviews/me` | `{rating 1–5, comment?}`: only if you watched it (a confirmed booking whose show has started) |
| 👤 | `DELETE /api/movies/{id}/reviews/me` | |
| 🔑 | `DELETE /api/admin/reviews/{id}` | Remove spam/abuse |

### Promo codes & loyalty
| | Method & path | Notes |
|---|---|---|
| 🔑 | `GET/POST /api/admin/promos`, `PUT/DELETE /api/admin/promos/{id}` | `{code, discountType: PERCENT\|FIXED, discountValue, minTotal?, maxUses?, validFrom?, validUntil?, active?}` |

Demo codes: `WELCOME10` (10% off) and `POPCORN3000` (3,000 KS off orders over 30,000 KS).
Loyalty: every confirmed booking whose show has started is a stamp; 5 stamps = 1 reward =
the cheapest seat in your next booking is free. The loyalty discount comes first, then the promo.
A promo use is claimed with a single SQL `UPDATE … WHERE used_count < max_uses`, so two people
can't both take the last use, and it's given back if the booking is cancelled.

Errors always look like:
```json
{ "status": 409, "error": "Conflict", "message": "Already booked: C6", "fields": null }
```

## How double booking is prevented

Two layers, both in `booking/`:

1. `BookingService.create` loads the showtime with `SELECT … FOR UPDATE`
   (`ShowtimeRepository.findByIdForUpdate`), so bookings for one showtime run one at a time,
   then checks which seats are already taken.
2. The table has a **partial unique index**:
   `UNIQUE (showtime_id, seat_label) WHERE active`. Even buggy code can't save the same
   seat twice. Cancelling sets `active = false`, which frees the seat.

## Code layout

```
com.urticket
├── config/      SecurityConfig (JWT, roles, CORS), AppProperties
├── common/      ApiException, GlobalExceptionHandler (JSON errors)
├── user/        User entity, register/login/profile, TokenService, first-admin setup
├── movie/       Movie entity + CRUD
├── theater/     Theater entity (seat grid + tier pricing logic) + CRUD
├── showtime/    Showtime entity, listing, seat map, overlap checks
├── food/        FoodItem + CRUD
├── booking/     Booking, BookingService (core logic), QrCodeService (ZXing), LoyaltyService
├── promo/       PromoCode + admin CRUD
├── review/      Reviews (verified viewers only)
├── email/       EmailSender (SMTP or log), templates, after-commit booking email
├── bank/        UrBank (TEST MODE): accounts, payments, transactions, PaymentGateway
└── admin/       Dashboard stats
src/main/resources/db/migration/   Flyway SQL: V1 schema, V2 demo data, V3 QR/email/reviews/promos, V4 UrBank
```

Good things to study for the Java certificate: **records** used for every request/response
(`*Dtos.java`), **enums** with a `switch` expression (`Theater.priceOf`), **streams**
(`ShowtimeController.seats`), **Optional** (`Theater.findSeat`), and concurrency with
`ExecutorService`/`CountDownLatch` in `BookingFlowTest`.

## Not done yet

- **Real payments**: UrBank is pretend. A real provider (KBZPay, WavePay, AYA Pay) needs a merchant
  account; implement `PaymentGateway` for it.
- **SMS** isn't sent (it needs a paid SMS provider account); email is.
