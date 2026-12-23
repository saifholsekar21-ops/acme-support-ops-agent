FROM rust:1.85-slim AS builder
WORKDIR /app
COPY Cargo.toml Cargo.lock* ./
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app/target/release/acme-support-rust-agent /usr/local/bin/acme-support-rust-agent
ENV PORT=8080
EXPOSE 8080
USER 10001:10001
ENTRYPOINT ["acme-support-rust-agent"]
