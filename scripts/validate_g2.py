#!/usr/bin/env python3
"""Kiểm tra gói MVP 6 hạng mục của cửa G2.

Sáu hạng mục lấy từ trọng tâm tuần 12:
  1. Chạy end-to-end (build + hợp đồng API)
  2. Bảng số (experiments/results)
  3. Kiểm thử tự động (tests/ + log thật)
  4. Đối chiếu đề cương (docs/proposal-compliance.md)
  5. Demo (kịch bản + video/ảnh chụp thủ công)
  6. Minh chứng (evidence/week-*/manifest.yaml)

Chỉ dùng thư viện chuẩn. Trả mã 1 nếu một kiểm tra TỰ ĐỘNG thất bại.
Hạng mục thủ công (video/ảnh chụp) không làm script fail, nhưng được báo rõ.
"""

from __future__ import annotations

import csv
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FINAL_AUDIT_LOG_DIR = ROOT / "evidence" / "final-audit" / "logs"
WEEK13_LOG_DIR = ROOT / "evidence" / "week-13" / "logs"
FALLBACK_LOG_DIR = ROOT / "evidence" / "week-11" / "logs"
LOG_DIR = (
    FINAL_AUDIT_LOG_DIR
    if (FINAL_AUDIT_LOG_DIR / "test-run.log").is_file()
    else (WEEK13_LOG_DIR if (WEEK13_LOG_DIR / "test-run.log").is_file() else FALLBACK_LOG_DIR)
)
RESULTS = ROOT / "experiments" / "results"

ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")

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

CONTROLLERS = [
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

EVIDENCE_TYPES = {
    "source_code",
    "git_diff",
    "pull_request",
    "screenshot",
    "demo_video",
    "test_report",
    "build_log",
    "training_log",
    "experiment_result",
    "dataset_metadata",
    "model_configuration",
    "architecture_diagram",
    "api_specification",
    "research_note",
    "thesis_draft",
    "external_artifact",
}

results: list[tuple[str, str, list[str]]] = []


def read(path: Path) -> str:
    try:
        return ANSI_RE.sub("", path.read_text(encoding="utf-8-sig", errors="replace"))
    except FileNotFoundError:
        return ""


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def add(check: str, status: str, details: list[str]) -> None:
    results.append((check, status, details))


def parse_build_log(name: str) -> dict:
    text = read(LOG_DIR / name)
    exit_code = re.search(r"^exit_code=(\d+)", text, re.MULTILINE)
    elapsed = re.search(r"^ELAPSED_MS=(\d+)", text, re.MULTILINE)
    return {
        "exists": bool(text),
        "status": "passed" if exit_code and exit_code.group(1) == "0" else "failed",
        "duration_ms": int(elapsed.group(1)) if elapsed else None,
    }


def parse_tap(text: str) -> dict:
    def number(pattern: str) -> int | None:
        match = re.search(pattern, text, re.MULTILINE)
        return int(match.group(1)) if match else None

    return {
        "total": number(r"^# tests (\d+)"),
        "passed": number(r"^# pass (\d+)"),
        "failed": number(r"^# fail (\d+)"),
        "exit_code": number(r"^exit_code=(\d+)"),
    }


def scan_routes() -> list[str]:
    routes = []
    for controller in CONTROLLERS:
        text = read(ROOT / "src" / "backend" / "src" / controller)
        base_match = re.search(r"@Controller\(([^)]*)\)", text)
        if not base_match:
            continue
        base = base_match.group(1).replace("'", "").replace('"', "").strip()
        for match in re.finditer(
            r"@(Get|Post|Patch|Put|Delete)\(\s*(?:['\"]([^'\"]*)['\"])?\s*\)",
            text,
        ):
            method = match.group(1).upper()
            sub_path = (match.group(2) or "").strip("/")
            routes.append(
                f"{method} /api/" + "/".join(part for part in (base, sub_path) if part)
            )
    return routes


def check_end_to_end() -> None:
    details = []
    ok = True

    for name in ("backend-build.log", "frontend-build.log"):
        build = parse_build_log(name)
        if not build["exists"]:
            ok = False
            details.append(f"THIẾU log {name}")
        elif build["status"] != "passed":
            ok = False
            details.append(f"{name}: build thất bại")
        else:
            details.append(
                f"{name}: passed ({build['duration_ms']} ms)" if build["duration_ms"] else f"{name}: passed"
            )

    routes = scan_routes()
    missing = [route for route in REQUIRED_ENDPOINTS if route not in routes]
    if missing:
        ok = False
        details.append(f"Thiếu {len(missing)} endpoint: {', '.join(missing[:5])}")
    else:
        details.append(f"Hợp đồng API: {len(REQUIRED_ENDPOINTS)}/{len(REQUIRED_ENDPOINTS)} endpoint")

    for required_test in (
        "tests/unit/date-timezone.test.cjs",
        "tests/unit/availability.test.cjs",
        "tests/unit/business-rules.test.cjs",
        "tests/integration/rbac-isolation.test.cjs",
        "tests/integration/schema-api-contract.test.cjs",
    ):
        if not (ROOT / required_test).is_file():
            ok = False
            details.append(f"Thiếu test {required_test}")

    add("G2-1 Chạy end-to-end (build + hợp đồng API)", "PASS" if ok else "FAIL", details)


def check_metrics() -> None:
    details = []
    ok = True
    csv_path = RESULTS / "metrics_summary.csv"
    md_path = RESULTS / "metrics_summary.md"

    if not csv_path.is_file() or not md_path.is_file():
        add(
            "G2-2 Bảng số (experiments/results)",
            "FAIL",
            ["Thiếu metrics_summary.csv hoặc metrics_summary.md — chạy scripts/reproduce_results.py"],
        )
        return

    with csv_path.open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    values = {row["metric_id"]: row["value"] for row in rows}

    required_metrics = [
        "proposal.feature_completion",
        "test.pass_rate",
        "build.backend.duration",
        "build.frontend.duration",
        "database.schema_coverage",
        "api.endpoint_coverage",
    ]
    for metric in required_metrics:
        if metric not in values:
            ok = False
            details.append(f"Thiếu chỉ số {metric}")

    def as_float(metric: str) -> float:
        try:
            return float(values[metric])
        except (KeyError, ValueError):
            return -1.0

    checks = {
        "proposal.feature_completion": 100.0,
        "test.pass_rate": 100.0,
        "database.schema_coverage": 100.0,
        "api.endpoint_coverage": 100.0,
    }
    for metric, expected in checks.items():
        actual = as_float(metric)
        if actual < expected:
            ok = False
            details.append(f"{metric}={actual} < {expected}")
        else:
            details.append(f"{metric}={actual:.2f}%")

    for metric in ("build.backend.status", "build.frontend.status"):
        if values.get(metric) != "passed":
            ok = False
            details.append(f"{metric}={values.get(metric)}")

    details.append(f"{len(rows)} dòng số liệu trong CSV")

    markdown = read(md_path)
    for heading in ("## 1. Tóm tắt", "## 2. Đối chiếu đề cương", "## 3. Bảng đo chi tiết", "## 4. Cách tái lập"):
        if heading not in markdown:
            ok = False
            details.append(f"Markdown thiếu mục {heading}")

    add("G2-2 Bảng số (experiments/results)", "PASS" if ok else "FAIL", details)


def check_tests() -> None:
    details = []
    ok = True
    log_path = LOG_DIR / "test-run.log"
    text = read(log_path)

    if not text:
        add("G2-3 Kiểm thử tự động", "FAIL", [f"Thiếu {rel(log_path)}"])
        return

    tap = parse_tap(text)
    if tap["failed"] != 0:
        ok = False
        details.append(f"{tap['failed']} test lỗi")
    if tap["exit_code"] != 0:
        ok = False
        details.append(f"exit_code={tap['exit_code']}")
    if not tap["total"] or not tap["passed"]:
        ok = False
        details.append("Không đọc được số test từ log TAP")
    else:
        if tap["total"] != tap["passed"] + (tap["failed"] or 0):
            ok = False
            details.append("Tổng test không khớp pass + fail")
        details.append(f"{tap['passed']}/{tap['total']} test đạt, {tap['failed']} lỗi")

    test_files = sorted((ROOT / "tests").glob("**/*.test.cjs"))
    if len(test_files) < 3:
        ok = False
        details.append(f"Chỉ có {len(test_files)} tệp test")
    else:
        details.append(f"{len(test_files)} tệp test: " + ", ".join(rel(p) for p in test_files))

    for log_name in ("backend-build.log", "frontend-build.log"):
        if not (LOG_DIR / log_name).is_file():
            ok = False
            details.append(f"Thiếu log {log_name}")

    add("G2-3 Kiểm thử tự động + log thật", "PASS" if ok else "FAIL", details)


def check_proposal() -> None:
    details = []
    ok = True
    path = ROOT / "docs" / "proposal-compliance.md"
    text = read(path)

    if not text:
        add("G2-4 Đối chiếu đề cương", "FAIL", ["Thiếu docs/proposal-compliance.md"])
        return

    if len(text) < 6000:
        ok = False
        details.append(f"Tệp quá ngắn ({len(text)} ký tự) — có thể vẫn là bản mẫu")

    if re.search(r"\|\s*\|\s*\|\s*\|\s*đạt / điều chỉnh / chưa", text, re.IGNORECASE):
        ok = False
        details.append("Còn dòng bảng mẫu rỗng 'đạt / điều chỉnh / chưa'")

    for marker in ("Đạt", "Điều chỉnh", "Chưa"):
        occurrences = len(re.findall(rf"\b{re.escape(marker)}\b", text))
        if occurrences == 0:
            ok = False
            details.append(f"Thiếu trạng thái '{marker}'")
        else:
            details.append(f"Trạng thái '{marker}': {occurrences} lần")

    rows = re.findall(r"^\|\s*[A-F]-\d{2}\s*\|", text, re.MULTILINE)
    if len(rows) < 25:
        ok = False
        details.append(f"Chỉ có {len(rows)} dòng đối chiếu (cần >= 25)")
    else:
        details.append(f"{len(rows)} dòng đối chiếu")

    required_phrases = [
        "Quản lý khách hàng",
        "Lịch làm việc",
        "InBody",
        "tương tác",
        "Cảnh báo",
        "Dashboard",
        "RBAC",
        "Học viên",
        "Cổng Học viên",
        "Zalo OA",
        "ngoài phạm vi",
        "6 tính năng",
    ]
    for phrase in required_phrases:
        if phrase.lower() not in text.lower():
            ok = False
            details.append(f"Thiếu nội dung '{phrase}'")

    bad_paths = []
    for token in re.findall(r"`([^`]+)`", text):
        if token.startswith(("src/", "docs/", "tests/", "evidence/", "experiments/", "defense/", "scripts/")):
            if token.endswith("()") or "*" in token:
                continue
            if not (ROOT / token).exists():
                bad_paths.append(token)
    if bad_paths:
        ok = False
        details.extend(f"Đường dẫn không tồn tại: {p}" for p in sorted(set(bad_paths))[:8])
    else:
        details.append("Mọi đường dẫn mã nguồn được dẫn đều tồn tại")

    add("G2-4 Đối chiếu đề cương (2 vai trò)", "PASS" if ok else "FAIL", details)


def check_demo() -> None:
    details = []
    ok = True
    path = ROOT / "defense" / "demo-script.md"
    text = read(path)

    if not text:
        add("G2-5 Demo (kịch bản + media)", "FAIL", ["Thiếu defense/demo-script.md"])
        return

    if len(text) < 3000:
        ok = False
        details.append(f"Kịch bản quá ngắn ({len(text)} ký tự)")

    required = [
        "0900000000",
        "0901 234 567",
        "Dashboard",
        "InBody",
        "Lịch làm việc",
        "T2",
        "Zalo OA",
        "dự phòng",
        "409",
        "transaction",
    ]
    for phrase in required:
        if phrase.lower() not in text.lower():
            ok = False
            details.append(f"Kịch bản thiếu '{phrase}'")

    for section in ("## 2.", "## 3.", "## 4.", "## 5.", "## 7."):
        if section not in text:
            ok = False
            details.append(f"Thiếu mục {section}")

    media = []
    for demo_dir in (ROOT / "evidence").glob("week-*/demo"):
        if demo_dir.is_dir():
            for pattern in ("**/*.mp4", "**/*.mov", "**/*.webm"):
                media.extend(demo_dir.glob(pattern))
    manifest_video_entries = []
    for manifest_path in sorted((ROOT / "evidence").glob("week-*/manifest.yaml")):
        for entry in parse_manifest(manifest_path):
            if entry.get("type") == "demo_video":
                manifest_video_entries.append(entry)
                entry_path = entry.get("path")
                if entry_path and (ROOT / entry_path).is_file():
                    media.append(ROOT / entry_path)
    screenshots = []
    for folder in (
        ROOT / "defense",
        ROOT / "evidence" / "week-11" / "screenshots",
        ROOT / "evidence" / "week-12" / "screenshots",
    ):
        if folder.is_dir():
            for pattern in ("**/*.png", "**/*.jpg", "**/*.jpeg"):
                screenshots.extend(folder.glob(pattern))

    media = sorted({p.resolve() for p in media if p.is_file()})
    screenshots = [p for p in screenshots if p.is_file()]
    has_video = bool(media) or bool(manifest_video_entries)

    if has_video:
        if media:
            details.append(f"Video demo: {len(media)} tệp trong evidence/**/demo/ hoặc manifest")
        else:
            details.append(f"Video demo: {len(manifest_video_entries)} mục demo_video trong manifest")
    else:
        details.append("THỦ CÔNG: chưa có video demo trong evidence/**/demo/ hoặc manifest type demo_video")
    if screenshots:
        details.append(f"Ảnh chụp: {len(screenshots)} tệp")
    else:
        details.append("THỦ CÔNG: chưa có ảnh chụp màn hình")

    script_ok = ok
    manual_pending = not has_video or not screenshots
    status = "PASS" if script_ok and not manual_pending else ("THỦ CÔNG" if script_ok else "FAIL")
    add("G2-5 Demo (kịch bản + media)", status, details)


def parse_manifest(path: Path) -> list[dict]:
    entries = []
    current = None
    for raw_line in read(path).splitlines():
        line = raw_line.rstrip()
        item = re.match(r"\s*-\s+id:\s*['\"]?([^'\"#]+?)['\"]?\s*$", line)
        if item:
            current = {"id": item.group(1).strip()}
            entries.append(current)
            continue
        if current is None:
            continue
        field = re.match(r"\s+(id|task_id|type|path|url|criterion_id|description|version):\s*(.*)$", line)
        if field:
            key, value = field.group(1), field.group(2).strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
                value = value[1:-1]
            current[key] = value
    return entries


def parse_report(path: Path) -> list[dict]:
    """Tách task block đơn giản từ report.yaml (đủ dùng cho schema GPRS)."""
    text = read(path)
    task_blocks: list[str] = []
    current: list[str] | None = None
    in_tasks = False

    for line in text.splitlines():
        if re.match(r"^tasks:\s*$", line):
            in_tasks = True
            continue
        if not in_tasks:
            continue
        if line and not line.startswith(" "):
            break
        if re.match(r"^  -\s*", line):
            if current is not None:
                task_blocks.append("\n".join(current))
            current = [line]
        elif current is not None:
            current.append(line)

    if current is not None:
        task_blocks.append("\n".join(current))

    tasks = []
    for block in task_blocks:
        task_id = re.search(r"task_id:\s*['\"]?([A-Z0-9-]+)['\"]?", block)
        if not task_id:
            continue
        status = re.search(r"status:\s*['\"]?([a-z_]+)['\"]?", block)
        task = {
            "task_id": task_id.group(1),
            "status": status.group(1) if status else None,
            "evidence_ids": [],
        }
        evidence_line = re.search(r"evidence_ids:\s*(.*)", block)
        if evidence_line and "[]" not in evidence_line.group(1):
            task["evidence_ids"] = re.findall(r"E-W\d{2}-\d{3}", block)
        tasks.append(task)

    return tasks




def check_evidence() -> None:
    details = []
    ok = True

    manifests: dict[int, list[dict]] = {}
    for path in sorted((ROOT / "evidence").glob("week-*/manifest.yaml")):
        week_match = re.search(r"week-(\d+)", path.parent.name)
        if not week_match:
            continue
        week = int(week_match.group(1))
        entries = parse_manifest(path)
        manifests[week] = entries

        seen = set()
        for entry in entries:
            evidence_id = entry.get("id", "")
            if not re.match(r"^E-W\d{2}-\d{3}$", evidence_id):
                ok = False
                details.append(f"{rel(path)}: id sai định dạng {evidence_id}")
            if evidence_id in seen:
                ok = False
                details.append(f"{rel(path)}: trùng id {evidence_id}")
            seen.add(evidence_id)

            if not re.match(r"^W\d{2}-[TS]\d{2}$", entry.get("task_id", "")):
                ok = False
                details.append(f"{evidence_id}: task_id sai định dạng")
            if entry.get("type") not in EVIDENCE_TYPES:
                ok = False
                details.append(f"{evidence_id}: type không hợp lệ")

            if entry.get("path") and not (ROOT / entry["path"]).is_file():
                ok = False
                details.append(f"{evidence_id}: path không tồn tại {entry['path']}")

    for week in (4, 11, 12):
        if week not in manifests:
            ok = False
            details.append(f"Thiếu manifest tuần {week}")

    # Mọi task completed phải có evidence cùng tuần, đúng task_id, path tồn tại
    completed_tasks = 0
    for report_path in sorted((ROOT / "reports").glob("week-*/report.yaml")):
        week = int(re.search(r"week-(\d+)", report_path.parent.name).group(1))
        entries = manifests.get(week, [])
        by_id = {entry.get("id"): entry for entry in entries}
        for task in parse_report(report_path):
            if task.get("status") != "completed":
                continue
            completed_tasks += 1
            task_id = task["task_id"]
            if not task["evidence_ids"]:
                ok = False
                details.append(f"{task_id}: completed nhưng evidence_ids rỗng")
                continue
            for evidence_id in task["evidence_ids"]:
                entry = by_id.get(evidence_id)
                if not entry:
                    ok = False
                    details.append(f"{task_id}: {evidence_id} không có trong manifest tuần {week}")
                elif entry.get("task_id") != task_id:
                    ok = False
                    details.append(
                        f"{task_id}: {evidence_id} lại gắn với {entry.get('task_id')}"
                    )

    w04 = manifests.get(4, [])
    w04_ids = {entry.get("id") for entry in w04 if entry.get("task_id") == "W04-S01"}
    if not w04_ids:
        ok = False
        details.append("W04-S01 vẫn chưa có minh chứng trong tuần 4")
    else:
        details.append(f"W04-S01: {len(w04_ids)} minh chứng hợp lệ ({', '.join(sorted(w04_ids))})")

    week12_paths = {entry.get("path") for entry in manifests.get(12, [])}
    for artifact in (
        "docs/proposal-compliance.md",
        "defense/demo-script.md",
        "experiments/results/metrics_summary.csv",
        "experiments/results/metrics_summary.md",
        "evidence/week-11/logs/test-run.log",
    ):
        if artifact not in week12_paths:
            ok = False
            details.append(f"Manifest tuần 12 chưa tham chiếu {artifact}")

    details.append(f"Đã kiểm tra {completed_tasks} task completed và {sum(len(v) for v in manifests.values())} mục minh chứng")
    add("G2-6 Minh chứng (manifest + đường dẫn thật)", "PASS" if ok else "FAIL", details)


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    print("=" * 72)
    print("GATE G2 — KIỂM TRA GÓI MVP 6 HẠNG MỤC (DATN-K64-SV107)")
    print("=" * 72)

    check_end_to_end()
    check_metrics()
    check_tests()
    check_proposal()
    check_demo()
    check_evidence()

    manual = 0
    failed = 0
    for check, status, details in results:
        print(f"\n[{status}] {check}")
        for detail in details:
            print(f"    - {detail}")
        if status == "FAIL":
            failed += 1
        if status == "THỦ CÔNG":
            manual += 1

    automatable = len(results) - manual
    print("\n" + "=" * 72)
    if failed:
        print(f"KẾT LUẬN: {failed} kiểm tra tự động THẤT BẠI — chưa đóng gói G2.")
        return 1

    print(
        f"KẾT LUẬN: {automatable}/{automatable} kiểm tra tự động ĐẠT; "
        f"{manual} hạng mục thủ công còn lại (video demo + ảnh chụp)."
    )
    print("Có thể nộp gói MVP sau khi bổ sung media thủ công.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
