-- UrTicket schema. Flyway runs this once, in order, before the app starts.

CREATE TABLE app_user (
    id            BIGSERIAL PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    phone         VARCHAR(30),
    role          VARCHAR(20)  NOT NULL CHECK (role IN ('USER', 'ADMIN')),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE movie (
    id               BIGSERIAL PRIMARY KEY,
    title            VARCHAR(200) NOT NULL,
    description      TEXT,
    duration_minutes INT          NOT NULL CHECK (duration_minutes > 0),
    genre            VARCHAR(100),
    rating           NUMERIC(2,1) CHECK (rating BETWEEN 0 AND 5),
    release_date     DATE,
    director         VARCHAR(200),
    movie_cast       TEXT,
    language         VARCHAR(50)  NOT NULL DEFAULT 'English',
    trailer_url      VARCHAR(500),
    poster_url       VARCHAR(500),
    status           VARCHAR(20)  NOT NULL CHECK (status IN ('NOW_SHOWING', 'COMING_SOON', 'ENDED'))
);

-- Seat layout and tier prices live on the theater, matching the 14x12 grid
-- and premium/regular/economy/basic tiers used by the frontend.
CREATE TABLE theater (
    id             BIGSERIAL PRIMARY KEY,
    name           VARCHAR(100) NOT NULL,
    location       VARCHAR(200) NOT NULL,
    row_count      INT NOT NULL CHECK (row_count BETWEEN 1 AND 25),
    seats_per_row  INT NOT NULL CHECK (seats_per_row BETWEEN 1 AND 50),
    premium_rows   INT NOT NULL DEFAULT 0 CHECK (premium_rows >= 0),
    regular_rows   INT NOT NULL DEFAULT 0 CHECK (regular_rows >= 0),
    economy_rows   INT NOT NULL DEFAULT 0 CHECK (economy_rows >= 0),
    premium_price  NUMERIC(12,2) NOT NULL CHECK (premium_price >= 0),
    regular_price  NUMERIC(12,2) NOT NULL CHECK (regular_price >= 0),
    economy_price  NUMERIC(12,2) NOT NULL CHECK (economy_price >= 0),
    basic_price    NUMERIC(12,2) NOT NULL CHECK (basic_price >= 0),
    status         VARCHAR(20) NOT NULL CHECK (status IN ('ACTIVE', 'MAINTENANCE', 'INACTIVE')),
    CHECK (premium_rows + regular_rows + economy_rows <= row_count)
);

CREATE TABLE theater_facility (
    theater_id BIGINT NOT NULL REFERENCES theater(id) ON DELETE CASCADE,
    facility   VARCHAR(30) NOT NULL,
    PRIMARY KEY (theater_id, facility)
);

CREATE TABLE showtime (
    id         BIGSERIAL PRIMARY KEY,
    movie_id   BIGINT NOT NULL REFERENCES movie(id),
    theater_id BIGINT NOT NULL REFERENCES theater(id),
    starts_at  TIMESTAMP NOT NULL,
    format     VARCHAR(10) NOT NULL DEFAULT '2D',
    status     VARCHAR(20) NOT NULL CHECK (status IN ('SCHEDULED', 'CANCELLED'))
);
CREATE INDEX idx_showtime_movie ON showtime(movie_id, starts_at);
CREATE INDEX idx_showtime_theater ON showtime(theater_id, starts_at);

CREATE TABLE food_item (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    category    VARCHAR(50)  NOT NULL,
    price       NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    image       VARCHAR(500),
    available   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE booking (
    id             BIGSERIAL PRIMARY KEY,
    code           VARCHAR(20) NOT NULL UNIQUE,
    user_id        BIGINT NOT NULL REFERENCES app_user(id),
    showtime_id    BIGINT NOT NULL REFERENCES showtime(id),
    status         VARCHAR(20) NOT NULL CHECK (status IN ('CONFIRMED', 'CANCELLED')),
    payment_status VARCHAR(20) NOT NULL CHECK (payment_status IN ('PENDING', 'PAID', 'REFUNDED')),
    seat_total     NUMERIC(12,2) NOT NULL,
    food_total     NUMERIC(12,2) NOT NULL,
    total          NUMERIC(12,2) NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_booking_user ON booking(user_id, created_at DESC);
CREATE INDEX idx_booking_showtime ON booking(showtime_id);

CREATE TABLE booking_seat (
    id          BIGSERIAL PRIMARY KEY,
    booking_id  BIGINT NOT NULL REFERENCES booking(id) ON DELETE CASCADE,
    showtime_id BIGINT NOT NULL REFERENCES showtime(id),
    seat_label  VARCHAR(5)  NOT NULL,
    tier        VARCHAR(10) NOT NULL,
    price       NUMERIC(12,2) NOT NULL,
    active      BOOLEAN NOT NULL DEFAULT TRUE
);
-- The database itself refuses a second active booking of the same seat for the
-- same showtime, even if two requests arrive at the same instant.
-- Cancelled seats are set active = false, which frees them again.
CREATE UNIQUE INDEX uq_active_seat ON booking_seat(showtime_id, seat_label) WHERE active;

CREATE TABLE booking_food (
    id           BIGSERIAL PRIMARY KEY,
    booking_id   BIGINT NOT NULL REFERENCES booking(id) ON DELETE CASCADE,
    food_item_id BIGINT NOT NULL REFERENCES food_item(id),
    quantity     INT NOT NULL CHECK (quantity > 0),
    unit_price   NUMERIC(12,2) NOT NULL
);
