-- UrBank: money transfers between customers, and a faster admin payments list.

ALTER TABLE bank_transaction ALTER COLUMN type TYPE VARCHAR(20);
ALTER TABLE bank_transaction DROP CONSTRAINT bank_transaction_type_check;
ALTER TABLE bank_transaction ADD CONSTRAINT bank_transaction_type_check
    CHECK (type IN ('PAYMENT', 'RECEIVED', 'REFUND', 'TOP_UP', 'TRANSFER_OUT', 'TRANSFER_IN'));

-- The app sends a new request_id with each transfer the customer confirms. Sending the same one
-- again (double click, lost connection) can't move the money twice.
ALTER TABLE bank_transaction ADD COLUMN request_id UUID;
ALTER TABLE bank_transaction ADD CONSTRAINT uq_bank_tx_request UNIQUE (account_id, request_id);

CREATE INDEX idx_bank_payment_created ON bank_payment(created_at DESC);
