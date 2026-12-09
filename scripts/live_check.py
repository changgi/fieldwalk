#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""라이브 실조작 검증 — https://changgi.github.io/fieldwalk/ 에서 직접 눌러 확인한다.

사용법: python3 scripts/live_check.py [URL]
"""
from __future__ import annotations

import os
import pathlib
import re
import sys

for cand in (pathlib.Path("/workspace/pwlibs"), pathlib.Path.home() / "pwlibs"):
    if cand.exists():
        os.environ["LD_LIBRARY_PATH"] = str(cand) + ":" + os.environ.get("LD_LIBRARY_PATH", "")

from playwright.sync_api import sync_playwright  # noqa: E402

HANGUL = re.compile(r"[\uac00-\ud7af]")


def main() -> int:
    url = (sys.argv[1] if len(sys.argv) > 1 else "https://changgi.github.io/fieldwalk/").rstrip("/") + "/"
    results: list[tuple[str, bool, str]] = []
    errors: list[str] = []

    def check(name, ok, detail=""):
        results.append((name, bool(ok), detail))
        print(("  ✓ " if ok else "  ✗ ") + name + (f" — {detail}" if detail else ""))

    with sync_playwright() as p:
        b = p.chromium.launch(args=["--disable-gpu", "--disable-dev-shm-usage"])
        ctx = b.new_context(viewport={"width": 1920, "height": 1080}, accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        resp = page.goto(url, wait_until="load")
        page.wait_for_selector("#kpis .kpi", timeout=30000)
        check("HTTP 200", resp is not None and resp.status == 200, str(resp.status if resp else "none"))
        check("h1 하나", page.locator("h1").count() == 1)
        check("표본 6지점", page.locator("#order-table tbody tr").count() == 6, str(page.locator("#order-table tbody tr").count()))
        check("지도 지점 6개", page.locator("#map-wrap svg circle").count() == 6)
        check("일정 2일", page.locator("#day-cards .daycard").count() == 2)
        before = page.inner_text("#order-table tbody tr:first-child td:nth-child(2)")
        page.locator("#order-table tbody tr:first-child .move button").nth(1).click()
        page.wait_for_timeout(400)
        after = page.inner_text("#order-table tbody tr:first-child td:nth-child(2)")
        check("순서 바꾸기", before != after, f"{before} → {after}")
        page.select_option("#mode", "walk")
        page.wait_for_timeout(400)
        check("도보 재계산", "도보" in page.inner_text("#report-body"), "")
        with page.expect_download(timeout=20000) as dl:
            page.click("#export-csv")
        check("CSV 내려받기", dl.value.suggested_filename.endswith(".csv"), dl.value.suggested_filename)

        page2 = ctx.new_page()
        err2: list[str] = []
        page2.on("console", lambda m: err2.append(m.text) if m.type == "error" else None)
        page2.on("pageerror", lambda e: err2.append(str(e)))
        page2.goto(url + "?lang=en", wait_until="load")
        page2.wait_for_selector("#kpis .kpi", timeout=30000)
        body = page2.inner_text("body")
        ratio = len(HANGUL.findall(body)) / max(1, len(re.findall(r"[A-Za-z\uac00-\ud7af]", body)))
        check("영문판 한글 0.000", ratio < 0.001, f"{ratio:.4f}")
        check("영문판 콘솔 0", len(err2) == 0, "; ".join(err2[:2]))

        m = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        mp = m.new_page()
        mp.goto(url, wait_until="load")
        mp.wait_for_timeout(900)
        over = mp.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth")
        check("390px 넘침 0", over <= 0, f"{over}px")
        b.close()

    check("콘솔 오류 0", len([e for e in errors if "favicon" not in e.lower()]) == 0, "; ".join(errors[:3]))
    ok = sum(1 for _, passed, _ in results if passed)
    print(f"\n{ok}/{len(results)} 통과")
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
