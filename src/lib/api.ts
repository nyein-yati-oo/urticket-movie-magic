// Talks to the Spring Boot backend (see backend/README.md for every endpoint).
// The base URL comes from VITE_API_URL in .env, defaulting to the local backend.

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:8081";

const TOKEN_KEY = "urticket_token";

export const tokenStore = {
  get(): string | null {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token: string | null) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch { /* storage unavailable */ }
  },
};

/** Error thrown for any non-2xx response; message is the backend's own message. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string> | null) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = tokenStore.get();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, `Can't reach the server at ${API_URL}. Is the backend running?`);
  }

  if (res.status === 401 && token) {
    // Token expired or invalid: forget it so the app shows the login screen.
    tokenStore.set(null);
    window.dispatchEvent(new Event("urticket:logout"));
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let fields: Record<string, string> | null = null;
    try {
      const data = await res.json();
      if (data?.message) message = data.message;
      fields = data?.fields ?? null;
      if (fields) message += ": " + Object.entries(fields).map(([k, v]) => `${k} ${v}`).join(", ");
    } catch { /* not JSON */ }
    throw new ApiError(res.status, message, fields);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** GET an image (e.g. a ticket QR) with the login token; returns a Blob. */
async function getBlob(path: string): Promise<Blob> {
  const token = tokenStore.get();
  const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, `Couldn't load image (${res.status})`);
  return res.blob();
}

const get = <T,>(p: string) => request<T>("GET", p);
const post = <T,>(p: string, b?: unknown) => request<T>("POST", p, b ?? {});
const put = <T,>(p: string, b: unknown) => request<T>("PUT", p, b);
const del = (p: string) => request<void>("DELETE", p);

const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  });
  const str = s.toString();
  return str ? `?${str}` : "";
};

// ---- Types (mirror the backend's response records) -------------------------

export type Role = "USER" | "ADMIN";
export interface User { id: number; username: string; email: string; phone: string | null; role: Role }
export interface AuthResponse { token: string; expiresInSeconds: number; user: User }

export type MovieStatus = "NOW_SHOWING" | "COMING_SOON" | "ENDED";
export interface Movie {
  id: number; title: string; description: string | null; durationMinutes: number; genre: string | null;
  rating: number | null; releaseDate: string | null; director: string | null; cast: string | null;
  language: string; trailerUrl: string | null; posterUrl: string | null; status: MovieStatus;
  /** Average of audience reviews (1–5), null when there are none. */
  reviewAverage: number | null; reviewCount: number;
}
export type MovieInput = Omit<Movie, "id" | "reviewAverage" | "reviewCount">;

export type TheaterStatus = "ACTIVE" | "MAINTENANCE" | "INACTIVE";
export interface Pricing { premium: number; regular: number; economy: number; basic: number }
export interface Theater {
  id: number; name: string; location: string; rowCount: number; seatsPerRow: number; capacity: number;
  premiumRows: number; regularRows: number; economyRows: number; pricing: Pricing;
  facilities: string[]; status: TheaterStatus;
}
export type TheaterInput = Omit<Theater, "id" | "capacity">;

export type SeatTier = "PREMIUM" | "REGULAR" | "ECONOMY" | "BASIC";
export interface Seat { label: string; row: string; number: number; tier: SeatTier; price: number }
export interface SeatView extends Seat { status: "AVAILABLE" | "BOOKED" }

export interface Showtime {
  id: number; movieId: number; movieTitle: string; durationMinutes: number;
  theaterId: number; theaterName: string; location: string; startsAt: string; format: string;
  status: "SCHEDULED" | "CANCELLED"; capacity: number; seatsAvailable: number; minPrice: number;
}
export interface ShowtimeInput { movieId: number; theaterId: number; startsAt: string; format: string }
export interface SeatMap { showtime: Showtime; rows: number; seatsPerRow: number; seats: SeatView[] }

export interface FoodItem {
  id: number; name: string; description: string | null; category: string; price: number;
  image: string | null; available: boolean;
}
export type FoodInput = Omit<FoodItem, "id">;

export type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
export type PaymentStatus = "PENDING" | "PAID" | "REFUNDED" | "VOIDED";
export interface Booking {
  id: number; code: string; status: BookingStatus; paymentStatus: PaymentStatus;
  showtimeId: number; movieTitle: string; theaterName: string; startsAt: string;
  customerName: string; customerEmail: string;
  seats: { label: string; tier: SeatTier; price: number }[];
  food: { foodId: number; name: string; quantity: number; unitPrice: number }[];
  seatTotal: number; foodTotal: number; discountTotal: number; total: number;
  promoCode: string | null; loyaltyRewardUsed: boolean;
  createdAt: string; checkedInAt: string | null;
  /** While PENDING_PAYMENT: seats are held until this time. */
  holdExpiresAt: string | null;
  /** UrBank payment reference; the pay page is /bank/pay/{paymentReference}. */
  paymentReference: string | null;
}

// ---- UrBank (TEST MODE) ----
export type BankPaymentStatus = "PENDING" | "SUCCEEDED" | "CANCELLED" | "EXPIRED" | "REFUNDED";
export interface BankPayment {
  reference: string; merchantName: string; description: string; amount: number;
  status: BankPaymentStatus; expiresAt: string; secondsLeft: number; merchantReference: string;
}
export interface BankPayResult {
  paymentReference: string; transactionReference: string; amount: number; balanceAfter: number;
  payerName: string; accountNo: string; paidAt: string; merchantReference: string;
}
export interface BankTransaction {
  reference: string; type: "PAYMENT" | "RECEIVED" | "REFUND" | "TOP_UP" | "TRANSFER_OUT" | "TRANSFER_IN"; amount: number;
  balanceAfter: number; description: string; createdAt: string;
}
export interface BankAccount {
  accountNo: string; holderName: string; phone: string; balance: number; transactions: BankTransaction[];
}
/** Who a phone number belongs to; the name is partly hidden ("Kyaw K***"). */
export interface BankRecipient { phone: string; maskedName: string }
export interface BankTransferRequest {
  phone: string; pin: string; toPhone: string; amount: number; note?: string;
  /** A new UUID per confirmed transfer. Repeating it can't send the money twice. */
  requestId: string;
}
export interface BankSummary {
  balance: number; paid: number; refunded: number; pending: number;
  paidCount: number; refundedCount: number; pendingCount: number;
}
export interface BankPaymentRow {
  reference: string; bookingCode: string; description: string; amount: number; status: BankPaymentStatus;
  payerName: string | null; payerAccountNo: string | null;
  createdAt: string; paidAt: string | null; refundedAt: string | null;
}
/** Demo accounts the backend creates in test mode (all PIN 123456). Pretend money only. */
export const BANK_DEMO_ACCOUNTS = [
  { phone: "09111111111", name: "Aung Aung", note: "500,000 KS" },
  { phone: "09222222222", name: "Mya Mya", note: "10,000 KS (to test 'not enough money')" },
  { phone: "09333333333", name: "Kyaw Kyaw", note: "2,000,000 KS" },
];
export const BANK_DEMO_PIN = "123456";

export interface BookingRequest {
  showtimeId: number; seats: string[]; food?: { foodId: number; quantity: number }[];
  promoCode?: string; useLoyaltyReward?: boolean;
}
export interface Quote {
  seatTotal: number; foodTotal: number; loyaltyDiscount: number; promoDiscount: number; total: number;
  promoCode: string | null; promoMessage: string | null; loyaltyRewardsAvailable: number;
}
export interface LoyaltyStatus {
  stamps: number; stampsPerReward: number; stampsTowardNext: number;
  rewardsEarned: number; rewardsUsed: number; rewardsAvailable: number;
}

export interface Review {
  id: number; authorId: number; authorName: string; rating: number; comment: string | null;
  createdAt: string; updatedAt: string;
}
export interface ReviewList { average: number | null; count: number; reviews: Review[] }
export interface MyReviewStatus { canReview: boolean; reason: string | null; myReview: Review | null }

export type PromoType = "PERCENT" | "FIXED";
export interface Promo {
  id: number; code: string; description: string | null; discountType: PromoType; discountValue: number;
  minTotal: number; maxUses: number | null; usedCount: number;
  validFrom: string | null; validUntil: string | null; active: boolean;
}
export type PromoInput = Omit<Promo, "id" | "usedCount">;
export interface Page<T> { items: T[]; page: number; size: number; totalItems: number; totalPages: number }

export interface DashboardStats {
  totalMovies: number; totalTheaters: number; totalUsers: number; confirmedBookings: number;
  ticketsSold: number; totalRevenue: number;
  last7Days: { day: string; revenue: number; bookings: number }[];
  topMovies: { title: string; tickets: number; revenue: number }[];
}

// ---- Endpoints ---------------------------------------------------------------

export const api = {
  auth: {
    login: (email: string, password: string) => post<AuthResponse>("/api/auth/login", { email, password }),
    register: (username: string, email: string, password: string) =>
      post<AuthResponse>("/api/auth/register", { username, email, password }),
    me: () => get<User>("/api/users/me"),
    updateMe: (body: { username: string; phone?: string | null; currentPassword?: string; newPassword?: string }) =>
      put<User>("/api/users/me", body),
    addAdmin: (username: string, email: string, password: string) =>
      post<User>("/api/admin/users", { username, email, password }),
    forgotPassword: (email: string) => post<void>("/api/auth/forgot-password", { email }),
    resetPassword: (token: string, newPassword: string) =>
      post<void>("/api/auth/reset-password", { token, newPassword }),
    loyalty: () => get<LoyaltyStatus>("/api/users/me/loyalty"),
  },
  movies: {
    list: (p: { status?: MovieStatus; genre?: string; q?: string } = {}) => get<Movie[]>(`/api/movies${qs(p)}`),
    get: (id: number | string) => get<Movie>(`/api/movies/${id}`),
    create: (m: MovieInput) => post<Movie>("/api/movies", m),
    update: (id: number | string, m: MovieInput) => put<Movie>(`/api/movies/${id}`, m),
    remove: (id: number | string) => del(`/api/movies/${id}`),
  },
  theaters: {
    list: () => get<Theater[]>("/api/theaters"),
    get: (id: number | string) => get<Theater>(`/api/theaters/${id}`),
    seats: (id: number | string) => get<Seat[]>(`/api/theaters/${id}/seats`),
    create: (t: TheaterInput) => post<Theater>("/api/theaters", t),
    update: (id: number | string, t: TheaterInput) => put<Theater>(`/api/theaters/${id}`, t),
    updatePricing: (id: number | string, p: Pricing) => put<Theater>(`/api/theaters/${id}/pricing`, p),
  },
  showtimes: {
    list: (p: { movieId?: number | string; theaterId?: number | string; date?: string; includeCancelled?: boolean } = {}) =>
      get<Showtime[]>(`/api/showtimes${qs(p)}`),
    get: (id: number | string) => get<Showtime>(`/api/showtimes/${id}`),
    seats: (id: number | string) => get<SeatMap>(`/api/showtimes/${id}/seats`),
    create: (s: ShowtimeInput) => post<Showtime>("/api/showtimes", s),
    update: (id: number | string, s: ShowtimeInput) => put<Showtime>(`/api/showtimes/${id}`, s),
    cancel: (id: number | string) => del(`/api/showtimes/${id}`),
  },
  food: {
    list: (all = false) => get<FoodItem[]>(`/api/food${qs({ all })}`),
    get: (id: number | string) => get<FoodItem>(`/api/food/${id}`),
    create: (f: FoodInput) => post<FoodItem>("/api/food", f),
    update: (id: number | string, f: FoodInput) => put<FoodItem>(`/api/food/${id}`, f),
    remove: (id: number | string) => del(`/api/food/${id}`),
  },
  bookings: {
    create: (b: BookingRequest) => post<Booking>("/api/bookings", b),
    quote: (b: BookingRequest) => post<Quote>("/api/bookings/quote", b),
    qr: (code: string) => getBlob(`/api/bookings/${encodeURIComponent(code)}/qr`),
    mine: () => get<Booking[]>("/api/bookings/me"),
    get: (code: string) => get<Booking>(`/api/bookings/${code}`),
    cancel: (code: string) => post<Booking>(`/api/bookings/${code}/cancel`),
    all: (p: { status?: string; showtimeId?: number; page?: number; size?: number } = {}) =>
      get<Page<Booking>>(`/api/admin/bookings${qs(p)}`),
  },
  admin: {
    stats: () => get<DashboardStats>("/api/admin/stats"),
    checkIn: (code: string) => post<Booking>("/api/admin/check-in", { code }),
    bankSummary: () => get<BankSummary>("/api/admin/bank/summary"),
    bankPayments: (p: { status?: BankPaymentStatus; q?: string; page?: number; size?: number } = {}) =>
      get<Page<BankPaymentRow>>(`/api/admin/bank/payments${qs(p)}`),
  },
  reviews: {
    list: (movieId: number | string) => get<ReviewList>(`/api/movies/${movieId}/reviews`),
    mine: (movieId: number | string) => get<MyReviewStatus>(`/api/movies/${movieId}/reviews/me`),
    save: (movieId: number | string, rating: number, comment: string) =>
      put<Review>(`/api/movies/${movieId}/reviews/me`, { rating, comment }),
    removeMine: (movieId: number | string) => del(`/api/movies/${movieId}/reviews/me`),
    adminRemove: (reviewId: number) => del(`/api/admin/reviews/${reviewId}`),
  },
  bank: {
    payment: (ref: string) => get<BankPayment>(`/api/bank/payments/${encodeURIComponent(ref)}`),
    pay: (ref: string, phone: string, pin: string) =>
      post<BankPayResult>(`/api/bank/payments/${encodeURIComponent(ref)}/pay`, { phone, pin }),
    cancel: (ref: string) => post<void>(`/api/bank/payments/${encodeURIComponent(ref)}/cancel`),
    /** testMode: whether demo accounts and free test money are available. */
    config: () => get<{ testMode: boolean }>("/api/bank/config"),
    account: (phone: string, pin: string) => post<BankAccount>("/api/bank/account", { phone, pin }),
    topUp: (phone: string, pin: string, amount: number) =>
      post<BankAccount>("/api/bank/account/top-up", { phone, pin, amount }),
    openAccount: (name: string, phone: string, pin: string) =>
      post<BankAccount>("/api/bank/accounts", { name, phone, pin }),
    changePin: (phone: string, pin: string, newPin: string) =>
      post<void>("/api/bank/account/change-pin", { phone, pin, newPin }),
    recipient: (phone: string, pin: string, toPhone: string) =>
      post<BankRecipient>("/api/bank/account/recipient", { phone, pin, toPhone }),
    transfer: (t: BankTransferRequest) => post<BankAccount>("/api/bank/account/transfer", t),
  },
  promos: {
    list: () => get<Promo[]>("/api/admin/promos"),
    create: (p: PromoInput) => post<Promo>("/api/admin/promos", p),
    update: (id: number, p: PromoInput) => put<Promo>(`/api/admin/promos/${id}`, p),
    remove: (id: number) => del(`/api/admin/promos/${id}`),
  },
};

// ---- Formatting helpers --------------------------------------------------------

/** 26000 -> "26,000 KS" */
export const formatKs = (n: number | null | undefined) =>
  `${Math.round(Number(n ?? 0)).toLocaleString("en-US")} KS`;

/** "2026-12-20T19:00:00" -> "Dec 20, 2026" */
export const formatDate = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? iso + "T00:00:00" : iso)
    .toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

/** "2026-12-20T19:00:00" -> "7:00 PM" */
export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export const movieStatusLabel: Record<MovieStatus, string> = {
  NOW_SHOWING: "Now Showing",
  COMING_SOON: "Coming Soon",
  ENDED: "Ended",
};

/** Emoji stand-in when a movie has no poster image. */
export const posterFallback = (title: string) => {
  const emojis = ["🎬", "🍿", "🎞️", "🎥", "⭐", "🎭"];
  let h = 0;
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return emojis[h % emojis.length];
};

export const SWAGGER_URL = `${API_URL}/swagger-ui.html`;

/** The rating to show on a movie: audience average if there are reviews, else the admin's rating. */
export const displayRating = (m: Pick<Movie, "rating" | "reviewAverage" | "reviewCount">) =>
  m.reviewCount > 0 && m.reviewAverage != null ? Number(m.reviewAverage) : m.rating == null ? null : Number(m.rating);

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
