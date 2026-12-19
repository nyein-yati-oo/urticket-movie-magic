# UrTicket – Movie Ticket Booking

- **Frontend:** React + Vite + TypeScript + shadcn/ui (this folder)
- **Backend:** Java 21 + Spring Boot 3 + PostgreSQL (`backend/` folder, see [backend/README.md](backend/README.md))

## Run everything locally

You need **Node.js 18+**, **Java 21**, **Maven**, and **Docker** (or a local PostgreSQL).

**Terminal 1: database + backend**

```bash
cd backend
docker compose up -d        # PostgreSQL
mvn spring-boot:run         # API on http://localhost:8081
```

**Terminal 2: frontend**

```bash
npm install
npm run dev                 # http://localhost:8080
```

Open http://localhost:8080. API docs (Swagger): http://localhost:8081/swagger-ui.html
Test bank (UrBank): http://localhost:8080/bank, phone `09111111111`, PIN `123456`

| Account | Email | Password |
|---|---|---|
| Admin (created automatically) | `admin@urticket.local` | `Admin@12345` |
| Customer | Register on the site | |

The admin password and the test bank accounts above exist only on your own computer. Before putting
the site online, read [Going online](backend/README.md#going-online).

If the backend runs somewhere other than `http://localhost:8081`, copy `.env.example` to `.env`
and change `VITE_API_URL`. If you change the frontend's port, add it to the backend's
`CORS_ORIGINS` setting too.

## How the frontend talks to the backend

- `src/lib/api.ts`: every API call, the response types, and helpers like `formatKs`.
- `src/hooks/use-auth.tsx`: login state. The token is kept in `localStorage`, and if the
  backend rejects it (for example, expired), the user is logged out.
- Pages load data with TanStack Query (`useQuery` / `useMutation`).
- Admin pages (`/admin`, `/add-movie`, …) are wrapped in `RequireAdmin`; the backend also
  checks the ADMIN role on every admin request.

## What works

**Customers:** browse now-showing and coming-soon movies, search and filter by genre, view
details and audience reviews, pick a date and showtime, choose seats on the live seat map
(seats taken by others are greyed out and refresh every 15 s), add food, apply a **promo code**
or a **free-seat reward** (watch 5 → 1 free), then **pay at UrBank**, a pretend bank in TEST MODE
(seats are held for 10 minutes; phone + 6-digit PIN with an on-screen keypad; receipt), and get a
**QR-code ticket** (also emailed). At `/bank` customers can open their own UrBank account, send money, change their PIN and see a statement. Cancelling a paid booking refunds the money to UrBank. Under Profile: loyalty stamps, upcoming and past bookings with "Show ticket",
cancel before the show, edit name, phone and password. **Forgot password** emails a reset link.
After watching, customers can **review** the movie (1–5 stars + comment).

**Admins:** live dashboard numbers and charts; add/edit/delete movies and food; add/edit/cancel
showtimes (overlaps are refused); add/edit theaters and their seat tiers; change seat
prices; see and cancel all bookings; **check-in** tickets at the door by scanning the QR with
the camera (or typing the code); create and manage **promo codes**; see UrBank payments and totals and give refunds on the **Bank** page; remove abusive reviews;
add more admins; open the **API docs**.

**Check-in camera:** browsers only allow the camera on `https://` or `localhost`. When you
deploy, use HTTPS. Typing the code always works.

## Not done yet

- Payment uses UrBank, a pretend bank. Real KBZPay/WavePay needs a merchant account (see backend/README.md).
- Emails go to the backend log on your own computer, and nowhere online, until you set the mail settings (see backend/README.md).
- SMS isn't sent (needs a paid SMS provider).
- Posters are image URLs typed in the movie form; there is no file upload.
