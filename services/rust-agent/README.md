# Acme Support Rust AI Agent

A standalone Rust HTTP service for advisory-only support-ticket triage. It is based on the open-source [Rig](https://github.com/0xPlaygrounds/rig) agent framework and its [NVIDIA NIM provider](https://crates.io/crates/rig-nvidia).

## Responsibilities

- Classify tickets, priority, sentiment, department and confidence.
- Produce a customer-safe response draft for staff review.
- Flag security issues and require human review for security, Critical priority or confidence below 0.75.
- Never send customer messages, issue refunds, change accounts, close tickets or modify support records.

## Run locally

1. Install Rust stable and Cargo.
2. Copy `.env.example` to `.env`.
3. Set `NVIDIA_API_KEY` and a random `RUST_AGENT_TOKEN` (32+ characters).
4. Run `cargo test`.
5. Run `cargo run --release`.

The service listens on `0.0.0.0:8080` by default.

## API

- `GET /health` — process liveness; does not reveal credentials.
- `GET /ready` — returns 200 only when the NVIDIA API key is configured; it does not perform a live inference test.
- `POST /v1/triage` — requires `Authorization: Bearer <RUST_AGENT_TOKEN>`.

Request body:

```json
{
  "subject": "Password reset email not received",
  "message": "I tried twice and checked my spam folder."
}
```

The response is a validated JSON triage object. The caller should treat any non-2xx response as a failed triage and keep the ticket in the human-review queue.

## Deployment

Build with the included Dockerfile on a Rust-capable container host. Configure `NVIDIA_API_KEY` and `RUST_AGENT_TOKEN` as server-side secrets. Do not put either value in Next.js public environment variables, client-side code, GitHub commits, or the Android/browser client.

The agent service and model inference have separate costs and quotas. The source code and Rig framework are open source; NVIDIA inference is subject to NVIDIA's account limits and current service terms.
