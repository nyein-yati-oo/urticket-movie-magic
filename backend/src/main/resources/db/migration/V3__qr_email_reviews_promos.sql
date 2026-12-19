-- Check-in at the cinema door (QR scan).
ALTER TABLE booking ADD COLUMN checked_in_at TIMESTAMPTZ;

-- Discounts: promo code and loyalty reward. total = seat_total + food_total - discount_total.
ALTER TABLE booking ADD COLUMN discount_total NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE booking ADD COLUMN promo_code VARCHAR(30);
ALTER TABLE booking ADD COLUMN loyalty_reward_used BOOLEAN NOT NULL DEFAULT FALSE;

-- Password reset links. Only a SHA-256 hash of the token is stored.
CREATE TABLE password_reset_token (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One review per user per movie.
CREATE TABLE review (
    id          BIGSERIAL PRIMARY KEY,
    movie_id    BIGINT NOT NULL REFERENCES movie(id) ON DELETE CASCADE,
    user_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    rating      INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     VARCHAR(1000),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_review_movie_user UNIQUE (movie_id, user_id)
);
CREATE INDEX idx_review_movie ON review(movie_id, created_at DESC);

CREATE TABLE promo_code (
    id               BIGSERIAL PRIMARY KEY,
    code             VARCHAR(30) NOT NULL UNIQUE,
    description      VARCHAR(200),
    discount_type    VARCHAR(10) NOT NULL CHECK (discount_type IN ('PERCENT', 'FIXED')),
    discount_value   NUMERIC(12,2) NOT NULL CHECK (discount_value > 0),
    min_total        NUMERIC(12,2) NOT NULL DEFAULT 0,
    max_uses         INT CHECK (max_uses IS NULL OR max_uses > 0),
    used_count       INT NOT NULL DEFAULT 0,
    valid_from       DATE,
    valid_until      DATE,
    active           BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK (discount_type <> 'PERCENT' OR discount_value <= 100)
);

INSERT INTO promo_code (code, description, discount_type, discount_value, min_total)
VALUES ('WELCOME10', '10% off your booking', 'PERCENT', 10, 0),
       ('POPCORN3000', '3,000 KS off orders over 30,000 KS', 'FIXED', 3000, 30000);
