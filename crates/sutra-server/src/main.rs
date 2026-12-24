//! `sutra-server` — Zero-knowledge E2EE sync server for SUTRA.
//!
//! Milestone 0 foundation: exposes `/health` with structured JSON diagnostics
//! and verified integration tests. Full auth, `WebSockets`, and encrypted delta
//! storage are implemented in Milestone 4.

use axum::{routing::get, Json, Router};
use std::net::SocketAddr;
use sutra_protocol::{ServerHealth, PROTOCOL_VERSION};
use tracing::info;

/// Builds the Axum router (extracted for zero-port integration testing).
pub fn build_router() -> Router {
    Router::new().route("/health", get(health_handler))
}

async fn health_handler() -> Json<ServerHealth> {
    Json(ServerHealth {
        service: "sutra-server".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        protocol_version: PROTOCOL_VERSION,
        status: "ok".to_string(),
    })
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "sutra_server=info".into()),
        )
        .init();

    let port: u16 = std::env::var("SUTRA_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8787);
    let addr = SocketAddr::from(([127, 0, 0, 1], port));

    info!(%addr, "starting sutra-server");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("bind TCP listener");
    axum::serve(listener, build_router())
        .await
        .expect("serve sutra-server");
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::Body,
        http::{Request, StatusCode},
    };
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    #[tokio::test]
    async fn health_endpoint_returns_ok_and_protocol_version() {
        let app = build_router();
        let response = app
            .oneshot(
                Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .expect("build request"),
            )
            .await
            .expect("call router");

        assert_eq!(response.status(), StatusCode::OK);
        let bytes = response
            .into_body()
            .collect()
            .await
            .expect("collect body")
            .to_bytes();
        let health: ServerHealth = serde_json::from_slice(&bytes).expect("parse ServerHealth");
        assert_eq!(health.service, "sutra-server");
        assert_eq!(health.status, "ok");
        assert_eq!(health.protocol_version, PROTOCOL_VERSION);
    }
}
