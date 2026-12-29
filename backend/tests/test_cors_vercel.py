from app.core.config import Settings


def test_vercel_cors_preflight_echoes_origin_and_credentials(client):
    vercel_origin = "https://end-to-end-mobile-preview.vercel.app"
    res = client.options(
        "/api/v1/auth/candidate/login",
        headers={
            "Origin": vercel_origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization",
        },
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == vercel_origin
    assert res.headers.get("access-control-allow-credentials") == "true"


def test_vercel_cors_actual_request_never_returns_wildcard(client):
    vercel_origin = "https://isp-app.vercel.app"
    res = client.post(
        "/api/v1/auth/candidate/login",
        headers={"Origin": vercel_origin},
        json={"email": "alex.chen@example.com", "password": "candidate123"},
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == vercel_origin
    assert res.headers.get("access-control-allow-origin") != "*"
    assert res.headers.get("access-control-allow-credentials") == "true"


def test_untrusted_origin_is_not_allowed(client):
    evil_origin = "https://evil-untrusted-origin.example.com"
    res = client.options(
        "/api/v1/auth/candidate/login",
        headers={
            "Origin": evil_origin,
            "Access-Control-Request-Method": "POST",
        },
    )
    assert res.headers.get("access-control-allow-origin") is None


def test_settings_cors_and_postgres_url_parsing():
    cfg = Settings(
        FRONTEND_URL="https://custom.hireapp.com/",
        BACKEND_CORS_ORIGINS="https://app1.vercel.app/, *",
        DATABASE_URL="postgres://user:pass@db.example.com:5432/postgres",
    )
    assert "https://custom.hireapp.com" in cfg.resolved_cors_origins
    assert "https://app1.vercel.app" in cfg.resolved_cors_origins
    assert "*" not in cfg.resolved_cors_origins
    assert cfg.DATABASE_URL.startswith("postgresql://")
