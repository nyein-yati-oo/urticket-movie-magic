-- UrBank: a pretend bank (TEST MODE) used to pay for tickets.
-- Kept in its own tables so it can later be replaced by a real gateway (KBZPay, WavePay, ...).

-- Bookings now wait for payment: seats are held until hold_expires_at.
ALTER TABLE booking DROP CONSTRAINT booking_status_check;
ALTER TABLE booking ADD CONSTRAINT booking_status_check
    CHECK (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED'));
ALTER TABLE booking DROP CONSTRAINT booking_payment_status_check;
ALTER TABLE booking ADD CONSTRAINT booking_payment_status_check
    CHECK (payment_status IN ('PENDING', 'PAID', 'REFUNDED', 'VOIDED'));
ALTER TABLE booking ADD COLUMN hold_expires_at TIMESTAMPTZ;
ALTER TABLE booking ADD COLUMN payment_reference VARCHAR(40) UNIQUE;
CREATE INDEX idx_booking_pending ON booking(hold_expires_at) WHERE status = 'PENDING_PAYMENT';

CREATE TABLE bank_account (
    id                   BIGSERIAL PRIMARY KEY,
    account_no           VARCHAR(20) NOT NULL UNIQUE,
    phone                VARCHAR(20) UNIQUE,
    holder_name          VARCHAR(100) NOT NULL,
    pin_hash             VARCHAR(100),
    balance              NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    type                 VARCHAR(10) NOT NULL CHECK (type IN ('CUSTOMER', 'MERCHANT')),
    failed_pin_attempts  INT NOT NULL DEFAULT 0,
    locked_until         TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE bank_payment (
    id                   BIGSERIAL PRIMARY KEY,
    reference            VARCHAR(40) NOT NULL UNIQUE,
    merchant_account_id  BIGINT NOT NULL REFERENCES bank_account(id),
    merchant_reference   VARCHAR(40) NOT NULL,
    description          VARCHAR(200) NOT NULL,
    amount               NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    status               VARCHAR(10) NOT NULL CHECK (status IN ('PENDING', 'SUCCEEDED', 'CANCELLED', 'EXPIRED', 'REFUNDED')),
    payer_account_id     BIGINT REFERENCES bank_account(id),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at           TIMESTAMPTZ NOT NULL,
    paid_at              TIMESTAMPTZ,
    refunded_at          TIMESTAMPTZ
);

CREATE TABLE bank_transaction (
    id             BIGSERIAL PRIMARY KEY,
    reference      VARCHAR(40) NOT NULL UNIQUE,
    account_id     BIGINT NOT NULL REFERENCES bank_account(id),
    payment_id     BIGINT REFERENCES bank_payment(id),
    type           VARCHAR(10) NOT NULL CHECK (type IN ('PAYMENT', 'RECEIVED', 'REFUND', 'TOP_UP')),
    amount         NUMERIC(14,2) NOT NULL,          -- negative = money out
    balance_after  NUMERIC(14,2) NOT NULL,
    description    VARCHAR(200) NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bank_tx_account ON bank_transaction(account_id, created_at DESC);
