#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""화면 실조작 검증 (Playwright) — 표본 → 순서 바꾸기 → 이동 수단 → 내보내기 → 영문판 → 모바일.

사용법: python3 scripts/e2e_check.py [--headed] [--shots snapshots]
"""
from __future__ import annotations

import argparse
import functools
import http.server
import os
import pathlib
import re
import socketserver
import sys
import threading

ROOT = pathlib.Path(__file__).resolve().parents[1]
for cand in (pathlib.Path("/workspace/pwlibs"), pathlib.Path.home() / "pwlibs"):
    if cand.exists():
        os.environ["LD_LIBRARY_PATH"] = str(cand) + ":" + os.environ.get("LD_LIBRARY_PATH", "")

from playwright.sync_api import sync_playwright  # noqa: E402

HANGUL = re.compile(r"[\uac00-\ud7af]")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(directory: pathlib.Path, port: int = 0):
    handler = functools.partial(Quiet, directory=str(directory))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", port), handler)
    httpd.allow_reuse_address = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--headed", action="store_true")
    ap.add_argument("--shots", default="")
    args = ap.parse_args()
    shots = pathlib.Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    httpd = serve(ROOT)
    port = httpd.server_address[1]
    url = f"http://127.0.0.1:{port}/index.html"
    results: list[tuple[str, bool, str]] = []
    errors: list[str] = []

    def check(name: str, ok: bool, detail: str = "") -> None:
        results.append((name, bool(ok), detail))
        print(("  ✓ " if ok else "  ✗ ") + name + (f" — {detail}" if detail else ""))

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not args.headed, args=["--disable-gpu", "--disable-dev-shm-usage"])
        ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        resp = page.goto(url, wait_until="load")
        page.wait_for_selector("#kpis .kpi", timeout=25000)

        check("응답 200", resp is not None and resp.status == 200, str(resp.status if resp else "none"))
        check("h1 하나", page.locator("h1").count() == 1)
        check("표본 6지점", "지점 6곳" in page.inner_text("#input-status"), page.inner_text("#input-status"))
        check("순서 표 6행", page.locator("#order-table tbody tr").count() == 6)
        check("일정 카드 2장", page.locator("#day-cards .daycard").count() == 2)
        check("KPI 4칸", page.locator("#kpis .kpi").count() == 4)
        check("지도 SVG 있음", page.locator("#map-wrap svg").count() == 1)
        check("지도 지점 6개", page.locator("#map-wrap svg circle").count() == 6)
        check("경로 꺾은선 있음", page.locator("#map-wrap svg polyline").count() == 1)
        check("읽기 오류 없음", "모든 줄을 읽었습니다" in page.inner_text("#parse-errors"), page.inner_text("#parse-errors"))
        check("보고서 6문장", page.locator("#report-body li").count() == 6, str(page.locator("#report-body li").count()))

        if shots:
            page.screenshot(path=str(shots / "e2e-01-plan-1920.png"), full_page=True)

        # 순서 직접 바꾸기
        first_before = page.inner_text("#order-table tbody tr:first-child td:nth-child(2)")
        page.locator("#order-table tbody tr:first-child .move button").nth(1).click()
        page.wait_for_timeout(300)
        first_after = page.inner_text("#order-table tbody tr:first-child td:nth-child(2)")
        check("아래 버튼이 순서를 바꿈", first_before != first_after, f"{first_before} → {first_after}")
        check("바꾼 뒤에도 6행", page.locator("#order-table tbody tr").count() == 6)

        # 이동 수단 바꾸기 — 도보는 대중교통보다 오래 걸린다
        def travel_minutes():
            text = page.inner_text("#report-body")
            m = re.search(r"이동 시간은 (\d+)분", text)
            return int(m.group(1)) if m else -1
        transit_min = travel_minutes()
        page.select_option("#mode", "walk")
        page.wait_for_timeout(300)
        walk_min = travel_minutes()
        check("도보가 대중교통보다 오래 걸림", walk_min > transit_min, f"{transit_min} → {walk_min}")
        check("도보 일정 재계산", page.locator("#day-cards .daycard").count() >= 2, str(page.locator("#day-cards .daycard").count()))

        # 하루 한도 줄이기 → 날이 늘어난다
        page.select_option("#mode", "transit")
        page.fill("#day-minutes", "180")
        page.dispatch_event("#day-minutes", "change")
        page.wait_for_timeout(300)
        check("한도 180분이면 2일 이상", page.locator("#day-cards .daycard").count() >= 2, str(page.locator("#day-cards .daycard").count()))

        # 파일 내보내기
        with page.expect_download(timeout=15000) as dl:
            page.click("#export-md")
        check("Markdown 다운로드", dl.value.suggested_filename.endswith(".md"), dl.value.suggested_filename)
        with page.expect_download(timeout=15000) as dl2:
            page.click("#export-csv")
        check("CSV 다운로드", dl2.value.suggested_filename.endswith(".csv"), dl2.value.suggested_filename)

        # 잘못된 줄
        page.fill("#places-text", "A, 37.5, 127\nB, 91, 127\nC, 37.6")
        page.click("#run-btn")
        page.wait_for_timeout(300)
        err = page.inner_text("#parse-errors")
        check("잘못된 줄 이유 표시", "위도" in err and "L2" in err, err.replace("\n", " ")[:80])
        check("읽은 지점 1곳", "지점 1곳" in page.inner_text("#input-status"), page.inner_text("#input-status"))

        if shots:
            page.click("#load-sample")
            page.wait_for_timeout(500)
            page.screenshot(path=str(shots / "e2e-02-plan-1920b.png"), full_page=True)

        # 영문판
        page2 = ctx.new_page()
        err2: list[str] = []
        page2.on("console", lambda m: err2.append(m.text) if m.type == "error" else None)
        page2.on("pageerror", lambda e: err2.append(str(e)))
        page2.goto(url + "?lang=en", wait_until="load")
        page2.wait_for_selector("#kpis .kpi", timeout=25000)
        body_en = page2.inner_text("body")
        ratio = len(HANGUL.findall(body_en)) / max(1, len(re.findall(r"[A-Za-z\uac00-\ud7af]", body_en)))
        check("영문판 한글 비율 < 0.01", ratio < 0.01, f"{ratio:.4f}")
        check("영문판 html lang=en", page2.get_attribute("html", "lang") == "en", page2.get_attribute("html", "lang") or "")
        check("영문판 6지점", "6 stops" in page2.inner_text("#input-status"), page2.inner_text("#input-status"))
        check("영문판 지도 지점 6개", page2.locator("#map-wrap svg circle").count() == 6)
        check("영문판 KO 토글", page2.locator(".ls a").count() >= 2, str(page2.locator(".ls a").count()))
        check("영문판 콘솔 오류 0", len(err2) == 0, "; ".join(err2[:2]))
        if shots:
            page2.screenshot(path=str(shots / "e2e-03-en-1920.png"), full_page=True)

        # 모바일
        m = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        mp = m.new_page()
        mp.goto(url, wait_until="load")
        mp.wait_for_timeout(900)
        over = mp.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth")
        check("390px 가로 넘침 0", over <= 0, f"{over}px")
        if shots:
            mp.screenshot(path=str(shots / "e2e-04-plan-390.png"), full_page=True)

        browser.close()

    check("콘솔 오류 0", len([e for e in errors if "favicon" not in e.lower()]) == 0, "; ".join(errors[:3]))
    ok = sum(1 for _, passed, _ in results if passed)
    print(f"\n{ok}/{len(results)} 통과")
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
