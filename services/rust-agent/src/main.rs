mod triage;

use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::{env, net::SocketAddr, sync::Arc};
use subtle::ConstantTimeEq;
use tower_http::{limit::RequestBodyLimitLayer, trace::TraceLayer};
use tracing::{error, info};

#[derive(Clone)]
struct AppState {
    bearer_token: Arc<String>,
    model: Arc<String>,
    nvidia_configured: bool,
}

#[derive(Deserialize)]
struct TriageRequest {
    subject: String,
    message: String,
}

#[derive(Serialize)]
struct ErrorResponse {
    error: &'static str,
}

async fn health() -> impl IntoResponse {
    (
        StatusCode::OK,
        Json(serde_json::json!({ "status": "ok", "service": "acme-support-rust-agent" })),
    )
}

async fn ready(State(state): State<AppState>) -> impl IntoResponse {
    if state.nvidia_configured {
        (
            StatusCode::OK,
            Json(serde_json::json!({ "status": "ready" })),
        )
    } else {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(
                serde_json::json!({ "status": "not_ready", "reason": "inference_provider_not_configured" }),
            ),
        )
    }
}

async fn triage(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<TriageRequest>,
) -> Result<Json<triage::TriageResult>, (StatusCode, Json<ErrorResponse>)> {
    let supplied = headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .unwrap_or("");

    let expected = state.bearer_token.as_bytes();
    let actual = supplied.as_bytes();
    if expected.len() != actual.len() || !bool::from(expected.ct_eq(actual)) {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(ErrorResponse {
                error: "Unauthorized",
            }),
        ));
    }

    let subject = input.subject.trim();
    let message = input.message.trim();
    if !(4..=180).contains(&subject.chars().count())
        || !(10..=10_000).contains(&message.chars().count())
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Invalid ticket subject or message",
            }),
        ));
    }

    match triage::classify(subject, message, state.model.as_str()).await {
        Ok(result) => Ok(Json(result)),
        Err(err) => {
            let _ = err;
            error!("Provider triage failed; request must remain in human review");
            Err((
                StatusCode::BAD_GATEWAY,
                Json(ErrorResponse {
                    error: "AI triage unavailable; send ticket for human review",
                }),
            ))
        }
    }
}

fn build_app(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/ready", get(ready))
        .route("/v1/triage", post(triage))
        .layer(RequestBodyLimitLayer::new(32 * 1024))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt()
        .with_env_filter(env::var("RUST_LOG").unwrap_or_else(|_| "info,tower_http=info".into()))
        .init();

    let token = env::var("RUST_AGENT_TOKEN").expect("RUST_AGENT_TOKEN must be configured");
    assert!(
        token.len() >= 32,
        "RUST_AGENT_TOKEN must contain at least 32 characters"
    );
    let model = env::var("NVIDIA_MODEL")
        .unwrap_or_else(|_| "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning".to_string());

    let nvidia_configured = env::var("NVIDIA_API_KEY").is_ok_and(|value| !value.trim().is_empty());
    let state = AppState {
        bearer_token: Arc::new(token),
        model: Arc::new(model),
        nvidia_configured,
    };
    let app = build_app(state);

    let port = env::var("PORT").unwrap_or_else(|_| "8080".into());
    let address: SocketAddr = format!("0.0.0.0:{port}")
        .parse()
        .expect("PORT must be a valid TCP port");
    let listener = tokio::net::TcpListener::bind(address)
        .await
        .expect("failed to bind HTTP listener");
    info!(%address, "Acme Support Rust Agent listening");
    axum::serve(listener, app)
        .await
        .expect("HTTP server failed");
}

#[cfg(test)]
mod api_tests {
    use super::*;
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;

    const TOKEN: &str = "test-only-token-that-is-at-least-32-chars";

    fn app() -> Router {
        build_app(AppState {
            bearer_token: Arc::new(TOKEN.to_string()),
            model: Arc::new("test-model".to_string()),
            nvidia_configured: true,
        })
    }

    async fn post_json(auth: Option<&str>, body: &str) -> StatusCode {
        let mut request = Request::builder()
            .method("POST")
            .uri("/v1/triage")
            .header(header::CONTENT_TYPE, "application/json");
        if let Some(token) = auth {
            request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        app()
            .oneshot(request.body(Body::from(body.to_owned())).unwrap())
            .await
            .unwrap()
            .status()
    }

    fn app_unconfigured() -> Router {
        build_app(AppState {
            bearer_token: Arc::new(TOKEN.to_string()),
            model: Arc::new("test-model".to_string()),
            nvidia_configured: false,
        })
    }

    #[tokio::test]
    async fn readiness_fails_when_provider_credentials_are_missing() {
        let response = app_unconfigured()
            .oneshot(
                Request::builder()
                    .uri("/ready")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    }

    #[tokio::test]
    async fn readiness_succeeds_when_provider_is_configured() {
        let response = app()
            .oneshot(
                Request::builder()
                    .uri("/ready")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn health_endpoint_is_public_and_healthy() {
        let response = app()
            .oneshot(
                Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn triage_rejects_missing_or_invalid_bearer_tokens() {
        let body = r#"{"subject":"Login issue","message":"I cannot sign in to my account."}"#;
        assert_eq!(post_json(None, body).await, StatusCode::UNAUTHORIZED);
        assert_eq!(
            post_json(Some("wrong-token"), body).await,
            StatusCode::UNAUTHORIZED
        );
    }

    #[tokio::test]
    async fn triage_rejects_subject_and_message_outside_limits() {
        let short_subject = r#"{"subject":"abc","message":"I cannot sign in to my account."}"#;
        let short_message = r#"{"subject":"Login issue","message":"short"}"#;
        assert_eq!(
            post_json(Some(TOKEN), short_subject).await,
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            post_json(Some(TOKEN), short_message).await,
            StatusCode::BAD_REQUEST
        );
    }

    #[tokio::test]
    async fn triage_rejects_malformed_json_before_calling_provider() {
        assert_eq!(
            post_json(Some(TOKEN), "{not-json").await,
            StatusCode::BAD_REQUEST
        );
    }
}
