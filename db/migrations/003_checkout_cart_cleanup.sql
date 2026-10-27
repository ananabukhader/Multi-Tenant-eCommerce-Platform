USE souqly_app;

ALTER TABLE checkout_idempotency
    ADD COLUMN cart_revision VARCHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD COLUMN purchased_items JSON NULL;