USE souqly_app;

CREATE TABLE IF NOT EXISTS checkout_idempotency (
                                                    account_id   BIGINT UNSIGNED NOT NULL,
                                                    request_key  VARCHAR(128)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_hash CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    order_id     BIGINT UNSIGNED NULL,
    created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (account_id, request_key)
    );