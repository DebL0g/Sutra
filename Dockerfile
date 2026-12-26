# Multi-stage production Dockerfile for SUTRA Zero-Knowledge Sync Server (`sutra-server`)
FROM rust:1.85-bookworm AS builder

WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY crates/sutra-protocol ./crates/sutra-protocol
COPY crates/sutra-core ./crates/sutra-core
COPY crates/sutra-server ./crates/sutra-server
COPY crates/sutra-ffi ./crates/sutra-ffi

# Strip desktop Tauri member for headless Linux server build
RUN sed -i '/"apps\/desktop\/src-tauri",/d' Cargo.toml \
 && cargo build --release -p sutra-server

FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /data

COPY --from=builder /app/target/release/sutra-server /usr/local/bin/sutra-server

ENV SUTRA_BIND=0.0.0.0:8787
ENV SUTRA_SERVER_DB=/data/sutra-server.db

EXPOSE 8787
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8787/health || exit 1

CMD ["sutra-server"]
