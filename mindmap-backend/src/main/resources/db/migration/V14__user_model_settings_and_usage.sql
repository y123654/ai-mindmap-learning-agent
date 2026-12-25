CREATE TABLE user_model_settings (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(80) NOT NULL,
    protocol VARCHAR(32) NOT NULL,
    base_url VARCHAR(512) NOT NULL,
    model_name VARCHAR(128) NOT NULL,
    encrypted_key TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    input_price NUMERIC(16,6),
    output_price NUMERIC(16,6),
    version BIGINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE model_usage_events (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    model_name VARCHAR(128) NOT NULL,
    operation VARCHAR(40) NOT NULL,
    outcome VARCHAR(16) NOT NULL,
    input_tokens BIGINT,
    output_tokens BIGINT,
    elapsed_ms BIGINT NOT NULL,
    estimated_cost NUMERIC(20,8),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_model_usage_user_created ON model_usage_events(user_id, created_at DESC);
