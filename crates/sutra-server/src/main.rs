//! Standalone binary runner for `sutra-server`.

use std::net::SocketAddr;
use sutra_server::{build_router, AppState};
use tracing::info;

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
    let db_path =
        std::env::var("SUTRA_SERVER_DB").unwrap_or_else(|_| "sutra-server.db".to_string());

    let state = AppState::open(&db_path).expect("initialize sutra-server SQLite store");
    let bind_host = std::env::var("SUTRA_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let ip: std::net::IpAddr = bind_host
        .parse()
        .unwrap_or(std::net::IpAddr::V4(std::net::Ipv4Addr::LOCALHOST));
    let addr = SocketAddr::from((ip, port));

    info!(%addr, %db_path, "starting sutra-server");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("bind TCP listener");
    axum::serve(listener, build_router(state))
        .await
        .expect("serve sutra-server");
}
