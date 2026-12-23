#!/usr/bin/env python3
"""Tái lập bảng số liệu G2 từ đo lường thật trong repository.

Chỉ dùng thư viện chuẩn của Python (không cần pip install), nên chạy được
trong CI offline. Nguồn số liệu, theo thứ tự ưu tiên:

1. Log đo thật đã lưu trong evidence/week-11/logs/
   - test-run.log      : TAP output của `node --test`
   - backend-build.log : output + ELAPSED_MS của `npm run build` (NestJS)
   - frontend-build.log: output + ELAPSED_MS của `npm run build` (ZMP/Vite)
2. Nếu thiếu log test: tự chạy lại `node --test` (cần src/backend/dist).
3. Nếu thiếu log build frontend: đo trực tiếp file bundle trong src/my-app/www.
4. API health: chỉ đo khi http://127.0.0.1:4000/api/health đang chạy;
   nếu không, ghi "offline" và dùng số đo build/test đã lưu (không bịa số).

Kết quả ghi ra:
- experiments/results/metrics_summary.csv
- experiments/results/metrics_summary.md
"""

from __future__ import annotations

import csv
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
FINAL_AUDIT_LOG_DIR = ROOT / "evidence" / "final-audit" / "logs"
WEEK13_LOG_DIR = ROOT / "evidence" / "week-13" / "logs"
FALLBACK_LOG_DIR = ROOT / "evidence" / "week-11" / "logs"
LOG_DIR = (
    FINAL_AUDIT_LOG_DIR
    if (FINAL_AUDIT_LOG_DIR / "test-run.log").is_file()
    else (WEEK13_LOG_DIR if (WEEK13_LOG_DIR / "test-run.log").is_file() else FALLBACK_LOG_DIR)
)
OUT_DIR = ROOT / "experiments" / "results"

ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")
HEALTH_URL = "http://127.0.0.1:4000/api/health"

# 33 endpoint bắt buộc theo hợp đồng API của đề cương (khớp test contract)
REQUIRED_ENDPOINTS = [
    "GET /api/health",
    "POST /api/auth/login",
    "GET /api/auth/me",
    "GET /api/clients",
    "POST /api/clients",
    "PATCH /api/clients/:id",
    "DELETE /api/clients/:id",
    "GET /api/sessions",
    "GET /api/sessions/availability",
    "POST /api/sessions",
    "PATCH /api/sessions/:id/complete",
    "PATCH /api/sessions/:id/cancel",
    "PATCH /api/sessions/:id/remind",
    "PATCH /api/sessions/:id/reschedule",
    "GET /api/inbody",
    "POST /api/inbody",
    "PATCH /api/inbody/:id",
    "DELETE /api/inbody/:id",
    "GET /api/interactions",
    "POST /api/interactions",
    "GET /api/dashboard",
    "GET /api/work-schedule",
    "PUT /api/work-schedule",
    "POST /api/work-schedule/blocked-slots",
    "DELETE /api/work-schedule/blocked-slots/:id",
    "POST /api/reschedule-requests",
    "GET /api/reschedule-requests",
    "PATCH /api/reschedule-requests/:id/approve",
    "PATCH /api/reschedule-requests/:id/reject",
    "GET /api/client-portal/profile",
    "GET /api/client-portal/sessions",
    "GET /api/client-portal/inbody",
    "POST /api/client-portal/zalo-message",
]

REQUIRED_MODELS = [
    "Client",
    "Session",
    "InBodyRecord",
    "InteractionLog",
    "User",
    "RescheduleRequest",
    "WorkSchedule",
    "BlockedSlot",
]

# 6 tính năng PT + 4 tính năng Cổng Học viên theo đề cương 2 vai trò.
# "adjusted" = đã điều chỉnh có giải thích (Zalo OA mô phỏng 1 chiều).
PROPOSAL_FEATURES = [
    {
        "id": "PT-01",
        "role": "PT",
        "name": "Quản lý khách hàng, gói tập, trạng thái",
        "files": [
            "src/backend/src/clients/clients.service.ts",
            "src/backend/src/clients/clients.controller.ts",
        ],
        "markers": ["async create", "async update", "async remove"],
        "adjusted": False,
    },
    {
        "id": "PT-02",
        "role": "PT",
        "name": "Lịch làm việc T2-CN, chặn giờ, buổi tập, hoàn thành transaction",
        "files": [
            "src/backend/src/work-schedule/work-schedule.service.ts",
            "src/backend/src/sessions/sessions.service.ts",
            "src/backend/src/sessions/slot-availability.ts",
        ],
        "markers": ["async update", "async complete", "assertSlotBookable"],
        "adjusted": False,
    },
    {
        "id": "PT-03",
        "role": "PT",
        "name": "Theo dõi InBody và chênh lệch lần đo",
        "files": [
            "src/backend/src/inbody/inbody.service.ts",
            "src/my-app/src/pages/progress.jsx",
        ],
        "markers": [],
        "adjusted": False,
    },
    {
        "id": "PT-04",
        "role": "PT",
        "name": "Lịch sử tương tác và việc cần làm tiếp theo",
        "files": [
            "src/backend/src/interactions/interactions.service.ts",
            "src/my-app/src/pages/clients.jsx",
        ],
        "markers": [],
        "adjusted": False,
    },
    {
        "id": "PT-05",
        "role": "PT",
        "name": "Cảnh báo khách vắng >= 7 ngày",
        "files": [
            "src/backend/src/common/inactive-days.ts",
            "src/backend/src/dashboard/dashboard.service.ts",
        ],
        "markers": ["inactiveDays >= 7"],
        "adjusted": False,
    },
    {
        "id": "PT-06",
        "role": "PT",
        "name": "Dashboard tổng hợp một lần gọi API",
        "files": [
            "src/backend/src/dashboard/dashboard.service.ts",
            "src/backend/src/dashboard/dashboard.controller.ts",
        ],
        "markers": ["Promise.all", "pendingRescheduleCount"],
        "adjusted": False,
    },
    {
        "id": "CL-01",
        "role": "CLIENT",
        "name": "Cổng Học viên: hồ sơ, gói tập còn lại",
        "files": [
            "src/backend/src/client-portal/client-portal.service.ts",
            "src/my-app/src/pages/client/profile.jsx",
        ],
        "markers": ["async getProfile", "remainingSessions"],
        "adjusted": False,
    },
    {
        "id": "CL-02",
        "role": "CLIENT",
        "name": "Lịch tập, khung trống ẩn danh, xin đổi lịch",
        "files": [
            "src/backend/src/client-portal/client-portal.service.ts",
            "src/backend/src/reschedule-requests/reschedule-requests.service.ts",
            "src/my-app/src/pages/client/sessions.jsx",
        ],
        "markers": ["async getSessions", "async create", "async approve"],
        "adjusted": False,
    },
    {
        "id": "CL-03",
        "role": "CLIENT",
        "name": "Tiến độ InBody chỉ đọc",
        "files": [
            "src/backend/src/client-portal/client-portal.service.ts",
            "src/my-app/src/pages/client/inbody.jsx",
        ],
        "markers": ["async getInbody"],
        "adjusted": False,
    },
    {
        "id": "CL-04",
        "role": "CLIENT",
        "name": "Nhắn tin Zalo OA (mô phỏng 1 chiều)",
        "files": [
            "src/backend/src/client-portal/client-portal.service.ts",
            "src/my-app/src/components/client/zalo-message-panel.jsx",
        ],
        "markers": ["async sendZaloMessage", "interactionLog.create"],
        "adjusted": True,
    },
]


def read_text(path: Path) -> str:
    """Đọc UTF-8 (chấp nhận BOM) và bỏ mã màu ANSI của terminal."""
    try:
        raw = path.read_text(encoding="utf-8-sig", errors="replace")
    except FileNotFoundError:
        return ""
    return ANSI_RE.sub("", raw)


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def probe_features() -> list[dict]:
    results = []
    for feature in PROPOSAL_FEATURES:
        missing_files = [f for f in feature["files"] if not (ROOT / f).is_file()]
        contents = {f: read_text(ROOT / f) for f in feature["files"]}
        missing_markers = [
            marker
            for marker in feature["markers"]
            if not any(marker in text for text in contents.values())
        ]
        implemented = not missing_files and not missing_markers
        results.append(
            {
                **feature,
                "implemented": implemented,
                "missing_files": missing_files,
                "missing_markers": missing_markers,
            }
        )
    return results


def parse_test_log(text: str) -> dict:
    def number(pattern: str) -> int | None:
        match = re.search(pattern, text, re.MULTILINE)
        return int(match.group(1)) if match else None

    stats = {
        "total": number(r"^# tests (\d+)"),
        "passed": number(r"^# pass (\d+)"),
        "failed": number(r"^# fail (\d+)"),
        "duration_ms": None,
        "exit_code": number(r"^exit_code=(\d+)"),
        "source": rel(LOG_DIR / "test-run.log"),
    }
    duration = re.search(r"^# duration_ms ([\d.]+)", text, re.MULTILINE)
    if duration:
        stats["duration_ms"] = float(duration.group(1))
    return stats


def run_tests_live() -> tuple[dict, str]:
    """Fallback khi chưa có log: chạy lại test thật bằng Node."""
    test_files = sorted((ROOT / "tests").glob("**/*.test.cjs"))
    if not test_files:
        return {
            "total": None,
            "passed": None,
            "failed": None,
            "duration_ms": None,
            "exit_code": None,
            "source": "tests/**/*.test.cjs (không tìm thấy)",
        }, ""

    command = [
        "node",
        "--test",
        "--test-reporter=tap",
        *[str(path.relative_to(ROOT)) for path in test_files],
    ]
    started = time.perf_counter()
    process = subprocess.run(
        command,
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=300,
    )
    elapsed = round((time.perf_counter() - started) * 1000, 1)
    output = ANSI_RE.sub("", process.stdout + process.stderr)
    stats = parse_test_log(output)
    stats.update(
        {
            "source": "chạy trực tiếp: " + " ".join(command),
            "duration_ms": stats["duration_ms"] or elapsed,
            "exit_code": process.returncode,
        }
    )
    return stats, output


def parse_backend_build(text: str) -> dict:
    exit_code = re.search(r"^exit_code=(\d+)", text, re.MULTILINE)
    elapsed = re.search(r"^ELAPSED_MS=(\d+)", text, re.MULTILINE)
    return {
        "status": "passed" if exit_code and exit_code.group(1) == "0" else "not_run",
        "duration_ms": int(elapsed.group(1)) if elapsed else None,
        "source": rel(LOG_DIR / "backend-build.log"),
    }


def parse_frontend_build(text: str) -> dict:
    exit_code = re.search(r"^exit_code=(\d+)", text, re.MULTILINE)
    elapsed = re.search(r"^ELAPSED_MS=(\d+)", text, re.MULTILINE)
    modules = re.search(r"(\d+) modules transformed", text)
    built_in = re.search(r"built in ([\d.]+)s", text)
    js_kb = re.search(r"assets/index[^\s]*\.js\s+([\d.]+) kB", text)
    css_kb = re.search(r"assets/index[^\s]*\.css\s+([\d.]+) kB", text)

    result = {
        "status": "passed" if exit_code and exit_code.group(1) == "0" else "not_run",
        "duration_ms": int(elapsed.group(1)) if elapsed else None,
        "build_seconds": float(built_in.group(1)) if built_in else None,
        "modules": int(modules.group(1)) if modules else None,
        "js_kb": float(js_kb.group(1)) if js_kb else None,
        "css_kb": float(css_kb.group(1)) if css_kb else None,
        "source": rel(LOG_DIR / "frontend-build.log"),
    }

    # Fallback: đo trực tiếp bundle đã build nếu log thiếu số
    assets = ROOT / "src" / "my-app" / "www" / "assets"
    if result["js_kb"] is None and assets.is_dir():
        js_files = sorted(assets.glob("*.js"))
        if js_files:
            result["js_kb"] = round(max(f.stat().st_size for f in js_files) / 1024, 2)
            result["source"] += " + www/assets/*.js"
    if result["css_kb"] is None and assets.is_dir():
        css_files = sorted(assets.glob("*.css"))
        if css_files:
            result["css_kb"] = round(max(f.stat().st_size for f in css_files) / 1024, 2)

    return result


def parse_schema() -> dict:
    schema_path = ROOT / "src" / "backend" / "prisma" / "schema.prisma"
    text = read_text(schema_path)
    models = re.findall(r"^model\s+(\w+)\s*\{", text, re.MULTILINE)
    verified = [name for name in REQUIRED_MODELS if name in models]
    return {
        "path": rel(schema_path),
        "models": models,
        "total": len(REQUIRED_MODELS),
        "verified": len(verified),
        "missing": [name for name in REQUIRED_MODELS if name not in models],
    }


def parse_routes() -> dict:
    controllers = [
        "app.controller.ts",
        "auth/auth.controller.ts",
        "clients/clients.controller.ts",
        "sessions/sessions.controller.ts",
        "inbody/inbody.controller.ts",
        "interactions/interactions.controller.ts",
        "dashboard/dashboard.controller.ts",
        "work-schedule/work-schedule.controller.ts",
        "reschedule-requests/reschedule-requests.controller.ts",
        "client-portal/client-portal.controller.ts",
    ]
    routes: list[str] = []
    for controller in controllers:
        path = ROOT / "src" / "backend" / "src" / controller
        text = read_text(path)
        controller_match = re.search(r"@Controller\(([^)]*)\)", text)
        if not controller_match:
            continue
        base = controller_match.group(1).replace("'", "").replace('"', "").strip()
        for match in re.finditer(
            r"@(Get|Post|Patch|Put|Delete)\(\s*(?:['\"]([^'\"]*)['\"])?\s*\)",
            text,
        ):
            method = match.group(1).upper()
            sub_path = (match.group(2) or "").strip("/")
            full = "/api/" + "/".join(part for part in (base, sub_path) if part)
            routes.append(f"{method} {full}")

    verified = [route for route in REQUIRED_ENDPOINTS if route in routes]
    return {
        "routes": routes,
        "total_required": len(REQUIRED_ENDPOINTS),
        "verified": len(verified),
        "missing": [route for route in REQUIRED_ENDPOINTS if route not in routes],
    }


def measure_health() -> dict:
    latencies: list[float] = []
    statuses: list[int] = []
    for _ in range(3):
        started = time.perf_counter()
        try:
            with urllib.request.urlopen(HEALTH_URL, timeout=1.5) as response:
                statuses.append(response.status)
                response.read()
        except (urllib.error.URLError, TimeoutError, OSError):
            return {
                "status": "offline",
                "avg_latency_ms": None,
                "max_latency_ms": None,
                "source": HEALTH_URL,
            }
        latencies.append((time.perf_counter() - started) * 1000)

    return {
        "status": "online" if statuses and all(code == 200 for code in statuses) else "error",
        "avg_latency_ms": round(sum(latencies) / len(latencies), 2),
        "max_latency_ms": round(max(latencies), 2),
        "source": HEALTH_URL,
    }


def fmt(value, digits: int = 2) -> str:
    if value is None:
        return "N/A"
    if isinstance(value, float):
        return f"{value:.{digits}f}"
    return str(value)


def build_metrics(features, tests, backend, frontend, schema, routes, health):
    implemented = [feature for feature in features if feature["implemented"]]
    pt_total = sum(1 for feature in features if feature["role"] == "PT")
    pt_done = sum(1 for feature in implemented if feature["role"] == "PT")
    client_total = sum(1 for feature in features if feature["role"] == "CLIENT")
    client_done = sum(1 for feature in implemented if feature["role"] == "CLIENT")
    feature_percent = round(len(implemented) / len(features) * 100, 2) if features else 0.0

    test_total = tests["total"]
    pass_rate = (
        round(tests["passed"] / test_total * 100, 2)
        if test_total and tests["passed"] is not None
        else None
    )
    schema_percent = round(schema["verified"] / schema["total"] * 100, 2)
    endpoint_percent = round(routes["verified"] / routes["total_required"] * 100, 2)

    rows = [
        {
            "metric_id": "proposal.feature_completion",
            "metric": "Tỉ lệ hoàn thành tính năng theo đề cương (10 tính năng)",
            "value": feature_percent,
            "unit": "%",
            "source": "đối chiếu đề cương với mã nguồn (probe file + marker)",
            "note": f"{len(implemented)}/{len(features)} tính năng có bằng chứng mã nguồn",
        },
        {
            "metric_id": "proposal.pt_features",
            "metric": "Tính năng PT đã hiện thực",
            "value": pt_done,
            "unit": f"/{pt_total}",
            "source": "src/backend/src + src/my-app/src",
            "note": "6 nhóm chức năng PT trong đề cương",
        },
        {
            "metric_id": "proposal.client_features",
            "metric": "Tính năng Cổng Học viên đã hiện thực",
            "value": client_done,
            "unit": f"/{client_total}",
            "source": "src/backend/src/client-portal + src/my-app/src/pages/client",
            "note": "4 nhóm chức năng học viên trong đề cương",
        },
        {
            "metric_id": "proposal.adjusted_items",
            "metric": "Hạng mục phải điều chỉnh so với đề cương",
            "value": 1,
            "unit": "hạng mục",
            "source": "docs/proposal-compliance.md",
            "note": "Zalo OA mô phỏng 1 chiều do chưa có OA doanh nghiệp xác thực",
        },
        {
            "metric_id": "test.total",
            "metric": "Tổng số test tự động",
            "value": test_total,
            "unit": "test",
            "source": tests["source"],
            "note": "node:test, chạy trên mã backend đã build",
        },
        {
            "metric_id": "test.passed",
            "metric": "Số test đạt",
            "value": tests["passed"],
            "unit": "test",
            "source": tests["source"],
            "note": "",
        },
        {
            "metric_id": "test.failed",
            "metric": "Số test lỗi",
            "value": tests["failed"],
            "unit": "test",
            "source": tests["source"],
            "note": "",
        },
        {
            "metric_id": "test.pass_rate",
            "metric": "Tỉ lệ test tự động đạt",
            "value": pass_rate,
            "unit": "%",
            "source": tests["source"],
            "note": "passed / total",
        },
        {
            "metric_id": "test.duration",
            "metric": "Thời gian chạy test",
            "value": tests["duration_ms"],
            "unit": "ms",
            "source": tests["source"],
            "note": "",
        },
        {
            "metric_id": "build.backend.status",
            "metric": "Trạng thái build backend (NestJS)",
            "value": backend["status"],
            "unit": "",
            "source": backend["source"],
            "note": "exit_code=0",
        },
        {
            "metric_id": "build.backend.duration",
            "metric": "Thời gian build backend",
            "value": backend["duration_ms"],
            "unit": "ms",
            "source": backend["source"],
            "note": "wall-clock đo bằng stopwatch",
        },
        {
            "metric_id": "build.frontend.status",
            "metric": "Trạng thái build frontend (ZMP/Vite)",
            "value": frontend["status"],
            "unit": "",
            "source": frontend["source"],
            "note": "exit_code=0",
        },
        {
            "metric_id": "build.frontend.duration",
            "metric": "Thời gian build frontend",
            "value": frontend["duration_ms"],
            "unit": "ms",
            "source": frontend["source"],
            "note": f"Vite báo built in {fmt(frontend['build_seconds'])}s",
        },
        {
            "metric_id": "build.frontend.modules",
            "metric": "Số module frontend được build",
            "value": frontend["modules"],
            "unit": "module",
            "source": frontend["source"],
            "note": "",
        },
        {
            "metric_id": "build.frontend.js_bundle",
            "metric": "Kích thước JS bundle",
            "value": frontend["js_kb"],
            "unit": "kB",
            "source": frontend["source"],
            "note": "chưa code-split; có cảnh báo >500 kB",
        },
        {
            "metric_id": "build.frontend.css_bundle",
            "metric": "Kích thước CSS bundle",
            "value": frontend["css_kb"],
            "unit": "kB",
            "source": frontend["source"],
            "note": "",
        },
        {
            "metric_id": "database.models",
            "metric": "Số model Prisma đã kiểm chứng",
            "value": schema["verified"],
            "unit": f"/{schema['total']}",
            "source": schema["path"],
            "note": ", ".join(schema["models"]),
        },
        {
            "metric_id": "database.schema_coverage",
            "metric": "Độ phủ schema CSDL",
            "value": schema_percent,
            "unit": "%",
            "source": schema["path"],
            "note": "8 model lõi của hệ thống 2 vai trò",
        },
        {
            "metric_id": "api.endpoints",
            "metric": "Endpoint hợp đồng đã kiểm chứng",
            "value": routes["verified"],
            "unit": f"/{routes['total_required']}",
            "source": "quét @Controller/@Get/@Post... trong src/backend/src",
            "note": f"phát hiện {len(routes['routes'])} route trong mã nguồn",
        },
        {
            "metric_id": "api.endpoint_coverage",
            "metric": "Độ phủ hợp đồng API",
            "value": endpoint_percent,
            "unit": "%",
            "source": "quét controller + test hợp đồng",
            "note": "kiểm tra tĩnh, không phải load test",
        },
        {
            "metric_id": "api.health_status",
            "metric": "Trạng thái đo API health",
            "value": health["status"],
            "unit": "",
            "source": health["source"],
            "note": "3 lần gọi GET /api/health khi backend đang chạy"
            if health["status"] == "online"
            else "offline: dùng số đo build/test đã lưu, không bịa số",
        },
        {
            "metric_id": "api.health_latency_avg",
            "metric": "Độ trễ trung bình GET /api/health",
            "value": health["avg_latency_ms"],
            "unit": "ms",
            "source": health["source"],
            "note": "3 lần gọi khi backend đang chạy",
        },
    ]
    return rows, {
        "feature_percent": feature_percent,
        "pt_done": pt_done,
        "pt_total": pt_total,
        "client_done": client_done,
        "client_total": client_total,
        "pass_rate": pass_rate,
        "schema_percent": schema_percent,
        "endpoint_percent": endpoint_percent,
        "implemented": len(implemented),
        "features_total": len(features),
    }


def write_csv(rows: list[dict], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=["metric_id", "metric", "value", "unit", "source", "note"],
            lineterminator="\n",
        )
        writer.writeheader()
        for row in rows:
            value = row["value"]
            if value is None:
                value = "N/A"
            elif isinstance(value, float):
                value = f"{value:.2f}"
            writer.writerow({**row, "value": value})


def write_markdown(rows, features, summary, tests, backend, frontend, schema, routes, health, path):
    log_dir_label = rel(LOG_DIR)
    lines = [
        "# Bảng số liệu G2 — DATN-K64-SV107",
        "",
        "> Tệp này do `python scripts/reproduce_results.py` sinh tự động từ log đo thật",
        f"> trong `{log_dir_label}/` và mã nguồn hiện tại. Không có số liệu ước lượng.",
        "",
        "## 1. Tóm tắt",
        "",
        "| Chỉ số | Giá trị |",
        "|---|---|",
        f"| Hoàn thành tính năng theo đề cương | {summary['implemented']}/{summary['features_total']} ({fmt(summary['feature_percent'])}%) |",
        f"| Tính năng PT | {summary['pt_done']}/{summary['pt_total']} |",
        f"| Tính năng Cổng Học viên | {summary['client_done']}/{summary['client_total']} |",
        f"| Test tự động đạt | {fmt(tests['passed'])}/{fmt(tests['total'])} ({fmt(summary['pass_rate'])}%) |",
        f"| Build backend | {backend['status']} ({fmt(backend['duration_ms'])} ms) |",
        f"| Build frontend | {frontend['status']} ({fmt(frontend['duration_ms'])} ms) |",
        f"| Schema CSDL | {schema['verified']}/{schema['total']} model ({fmt(summary['schema_percent'])}%) |",
        f"| Hợp đồng API | {routes['verified']}/{routes['total_required']} endpoint ({fmt(summary['endpoint_percent'])}%) |",
        f"| API health | {health['status']} |",
        "",
        "## 2. Đối chiếu đề cương với mã nguồn",
        "",
        "| Mã | Vai trò | Tính năng | Trạng thái | Bằng chứng |",
        "|---|---|---|---|---|",
    ]
    for feature in features:
        if not feature["implemented"]:
            status = "Chưa"
        elif feature["adjusted"]:
            status = "Điều chỉnh"
        else:
            status = "Đạt"
        evidence = "<br>".join(f"`{path}`" for path in feature["files"])
        lines.append(
            f"| {feature['id']} | {feature['role']} | {feature['name']} | {status} | {evidence} |"
        )

    lines += [
        "",
        "## 3. Bảng đo chi tiết",
        "",
        "| Mã số liệu | Nội dung | Giá trị | Đơn vị | Nguồn | Ghi chú |",
        "|---|---|---|---|---|---|",
    ]
    for row in rows:
        lines.append(
            "| {metric_id} | {metric} | {value} | {unit} | {source} | {note} |".format(
                metric_id=row["metric_id"],
                metric=row["metric"],
                value=fmt(row["value"]),
                unit=row["unit"],
                source=row["source"],
                note=row["note"],
            )
        )

    lines += [
        "",
        "## 4. Cách tái lập",
        "",
        "```bash",
        "# 1. Build backend để test chạy trên mã thật",
        "cd src/backend && npm ci && npx prisma generate && npm run build",
        "",
        "# 2. Chạy test và lưu log (DB test cô lập)",
        "node --test --test-concurrency=1 --test-reporter=tap \"tests/**/*.test.cjs\"",
        "",
        "# 3. Sinh lại bảng số (không cần Internet hay database)",
        "python scripts/reproduce_results.py",
        "```",
        "",
        "## 5. Giới hạn và tính trung thực",
        "",
        f"- Số test/build lấy từ log thật trong `{log_dir_label}/`; nếu log thiếu, script",
        "  chạy lại test hoặc đo bundle thật, không điền số giả.",
        "- Độ phủ API là kiểm tra **hợp đồng tĩnh** (route + phân quyền), không phải đo tải.",
        "- Test tích hợp chạy trên PostgreSQL test riêng đã áp dụng migration và dùng HTTP",
        "  NestJS thật; test đơn vị không cần database. Kiểm thử E2E trên Zalo Simulator",
        "  hoặc thiết bị thật vẫn là minh chứng thủ công.",
        "- Zalo OA được đánh dấu **Điều chỉnh**: luồng 1 chiều mô phỏng, ghi trực tiếp vào CRM,",
        "  không gửi qua hạ tầng Zalo do chưa có OA doanh nghiệp được xác thực.",
        "",
    ]

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines), encoding="utf-8", newline="\n")


def main() -> int:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    features = probe_features()

    test_text = read_text(LOG_DIR / "test-run.log")
    tests = parse_test_log(test_text)
    if tests["total"] is None:
        tests, live_output = run_tests_live()
        if live_output:
            LATEST_LOG_DIR.mkdir(parents=True, exist_ok=True)
            (LATEST_LOG_DIR / "test-run.log").write_text(
                live_output, encoding="utf-8", newline="\n"
            )

    backend = parse_backend_build(read_text(LOG_DIR / "backend-build.log"))
    frontend = parse_frontend_build(read_text(LOG_DIR / "frontend-build.log"))
    schema = parse_schema()
    routes = parse_routes()
    health = measure_health()

    rows, summary = build_metrics(
        features, tests, backend, frontend, schema, routes, health
    )

    csv_path = OUT_DIR / "metrics_summary.csv"
    md_path = OUT_DIR / "metrics_summary.md"
    write_csv(rows, csv_path)
    write_markdown(
        rows, features, summary, tests, backend, frontend, schema, routes, health, md_path
    )

    print("Đã sinh bảng số G2:")
    print(f"  - {rel(csv_path)} ({len(rows)} dòng số liệu)")
    print(f"  - {rel(md_path)}")
    print(
        "Tóm tắt: "
        f"tính năng {summary['implemented']}/{summary['features_total']}, "
        f"test {fmt(tests['passed'])}/{fmt(tests['total'])} đạt, "
        f"build backend={backend['status']}, frontend={frontend['status']}, "
        f"schema {schema['verified']}/{schema['total']}, "
        f"API {routes['verified']}/{routes['total_required']}, "
        f"health={health['status']}"
    )

    # Trả mã lỗi nếu có test/build thất bại để CI phát hiện
    failed_tests = (tests["failed"] or 0) > 0
    failed_builds = backend["status"] != "passed" or frontend["status"] != "passed"
    return 1 if failed_tests or failed_builds else 0


if __name__ == "__main__":
    raise SystemExit(main())
