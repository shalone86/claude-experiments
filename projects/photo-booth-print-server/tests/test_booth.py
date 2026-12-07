from __future__ import annotations

import io
import json
import re
import sys
import tempfile
import time
import unittest
from pathlib import Path

from PIL import Image

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app import create_app
from config import load_config
from image_processor import (
    PRINT_DPI,
    compute_draw_rect,
    compute_layout_boxes,
    format_4x6,
    format_print_image,
    load_oriented_rgb,
    orient_for_paper,
)
from overlays import OVERLAYS_DIR, discover_overlays, resolve_overlay_path
from mdns_responder import (
    build_mdns_a_response,
    encode_dns_name,
    extract_mdns_hostname,
    parse_mdns_queries,
    select_reply_ip,
)
from printer_backend import decode_printer_status, resolve_printer_name
from qr_generator import build_wifi_payload, escape_wifi_field, generate_qr_svg


def _make_jpeg_bytes(
    size: tuple[int, int],
    color: tuple[int, int, int] = (20, 90, 180),
    exif_orientation: int | None = None,
) -> bytes:
    img = Image.new("RGB", size, color)
    buf = io.BytesIO()
    save_kwargs: dict[str, object] = {"format": "JPEG", "quality": 92}
    if exif_orientation is not None:
        exif = Image.Exif()
        exif[0x0112] = exif_orientation
        save_kwargs["exif"] = exif.tobytes()
    img.save(buf, **save_kwargs)
    img.close()
    return buf.getvalue()


def _make_rgba_png_bytes(size: tuple[int, int]) -> bytes:
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    for x in range(size[0] // 4, (3 * size[0]) // 4):
        for y in range(size[1] // 4, (3 * size[1]) // 4):
            img.putpixel((x, y), (220, 40, 40, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    img.close()
    return buf.getvalue()


def _wait_for_job_status(client, job_id: str, expected: str, timeout: float = 5.0) -> dict:
    deadline = time.monotonic() + timeout
    last = {}
    while time.monotonic() < deadline:
        resp = client.get(f"/api/job/{job_id}")
        if resp.status_code == 200:
            last = resp.get_json()
            if last.get("status") == expected:
                return last
        time.sleep(0.05)
    raise AssertionError(f"Job {job_id} did not reach '{expected}', last={last}")


class ConfigTests(unittest.TestCase):
    def test_load_config_defaults_and_non_windows_dry_run(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            cfg_file = tmp_path / "config.json"
            cfg_file.write_text(
                json.dumps({"ssid": "BoothNet", "port": 80, "dry_run": False}),
                encoding="utf-8",
            )
            cfg = load_config(cfg_file)
            self.assertEqual(cfg["ssid"], "BoothNet")
            self.assertEqual(cfg["port"], 80)
            self.assertEqual(cfg["printer_name"], "CP-D80")
            self.assertEqual(cfg["admin_pin"], "1234")
            if sys.platform != "win32":
                self.assertTrue(cfg["effective_dry_run"])
                self.assertIn("non-windows", str(cfg["dry_run_reason"]))

            cfg_explicit = load_config(cfg_file, overrides={"dry_run": True})
            self.assertTrue(cfg_explicit["effective_dry_run"])
            self.assertEqual(cfg_explicit["dry_run_reason"], "config")


class ImageProcessorTests(unittest.TestCase):
    def test_exif_orientation_6_transposes_before_4x6(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "rotated.jpg"
            # Raw image is 800x400 (landscape) with EXIF Orientation 6 (90 deg CW needed -> portrait 400x800)
            p.write_bytes(_make_jpeg_bytes((800, 400), color=(30, 140, 70), exif_orientation=6))
            oriented = load_oriented_rgb(p)
            try:
                self.assertEqual(oriented.size, (400, 800))
                formatted = format_4x6(oriented, mode="fill")
                try:
                    self.assertEqual(formatted.size, (1200, 1800))
                    self.assertEqual(formatted.info.get("dpi"), (PRINT_DPI, PRINT_DPI))
                finally:
                    formatted.close()
            finally:
                oriented.close()

    def test_format_4x6_fill_and_fit_orientations(self) -> None:
        portrait_src = Image.new("RGB", (1000, 1600), (15, 65, 195))
        landscape_src = Image.new("RGB", (1600, 1000), (195, 65, 15))
        try:
            p_fill = format_4x6(portrait_src, mode="fill")
            p_fit = format_4x6(portrait_src, mode="fit")
            l_fill = format_4x6(landscape_src, mode="fill")
            l_fit = format_4x6(landscape_src, mode="fit")

            self.assertEqual(p_fill.size, (1200, 1800))
            self.assertEqual(p_fit.size, (1200, 1800))
            self.assertEqual(l_fill.size, (1800, 1200))
            self.assertEqual(l_fit.size, (1800, 1200))

            # Fill mode fills corners with image color (no white border)
            self.assertLess(p_fill.getpixel((5, 5))[0], 50)
            # Fit mode has crisp white outer border and photo in center
            self.assertEqual(p_fit.getpixel((5, 5)), (255, 255, 255))
            self.assertLess(p_fit.getpixel((600, 900))[0], 50)
            self.assertEqual(l_fit.getpixel((5, 5)), (255, 255, 255))
            self.assertGreater(l_fit.getpixel((900, 600))[0], 150)

            for im in (p_fill, p_fit, l_fill, l_fit):
                self.assertEqual(im.mode, "RGB")
                self.assertEqual(im.info.get("dpi"), (300, 300))
                im.close()
        finally:
            portrait_src.close()
            landscape_src.close()

    def test_rgba_png_composites_onto_white(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "alpha.png"
            p.write_bytes(_make_rgba_png_bytes((200, 300)))
            rgb = load_oriented_rgb(p)
            try:
                self.assertEqual(rgb.mode, "RGB")
                self.assertEqual(rgb.getpixel((2, 2)), (255, 255, 255))
                center = rgb.getpixel((100, 150))
                self.assertGreater(center[0], 180)
            finally:
                rgb.close()

    def test_orient_for_paper_and_draw_rect(self) -> None:
        landscape = Image.new("RGB", (1800, 1200), (10, 20, 30))
        portrait = Image.new("RGB", (1200, 1800), (10, 20, 30))
        try:
            rot_p = orient_for_paper(landscape, 1200, 1800)
            self.assertEqual(rot_p.size, (1200, 1800))
            if rot_p is not landscape:
                rot_p.close()

            same_l = orient_for_paper(landscape, 1800, 1200)
            self.assertEqual(same_l.size, (1800, 1200))

            rot_l = orient_for_paper(portrait, 1800, 1200)
            self.assertEqual(rot_l.size, (1800, 1200))
            if rot_l is not portrait:
                rot_l.close()
        finally:
            landscape.close()
            portrait.close()

        # Dye-sub 4x6 slight overscan (1240x1844) draws edge-to-edge
        self.assertEqual(compute_draw_rect(1200, 1800, 1240, 1844), (0, 0, 1240, 1844))
        # Letter paper (2550x3300) letterboxes centered inside printable bounds
        x0, y0, x1, y1 = compute_draw_rect(1200, 1800, 2550, 3300)
        self.assertEqual((x1 - x0, y1 - y0), (2200, 3300))
        self.assertEqual((x0, y0), (175, 0))

    def test_multi_size_dimensions_and_clockwise_rotation_and_pan_zoom(self) -> None:
        # Build a 4-quadrant 800x800 image: TL=Red, TR=Green, BL=Blue, BR=Yellow
        quad = Image.new("RGB", (800, 800), (0, 0, 0))
        quad.paste((220, 30, 30), (0, 0, 400, 400))
        quad.paste((30, 200, 40), (400, 0, 800, 400))
        quad.paste((30, 60, 220), (0, 400, 400, 800))
        quad.paste((230, 210, 30), (400, 400, 800, 800))
        try:
            expected_sizes = [
                ("2x6", "portrait", (600, 1800)),
                ("2x6", "landscape", (1800, 600)),
                ("4x6", "portrait", (1200, 1800)),
                ("4x6", "landscape", (1800, 1200)),
                ("6x6", "portrait", (1800, 1800)),
                ("6x8", "portrait", (1800, 2400)),
                ("6x8", "landscape", (2400, 1800)),
            ]
            for size_key, orient, dims in expected_sizes:
                out = format_print_image(quad, size=size_key, mode="fill", orientation=orient)
                try:
                    self.assertEqual(out.size, dims)
                    self.assertEqual(out.info.get("dpi"), (PRINT_DPI, PRINT_DPI))
                finally:
                    out.close()

            # Clockwise 90 deg rotation moves TL(Red) -> TR, TR(Green) -> BR, BR(Yellow) -> BL, BL(Blue) -> TL
            r90 = format_print_image(quad, size="6x6", mode="fill", rotation=90)
            try:
                self.assertGreater(r90.getpixel((1350, 450))[0], 180)  # TR Red
                self.assertLess(r90.getpixel((1350, 450))[1], 80)
                self.assertGreater(r90.getpixel((450, 450))[2], 180)   # TL Blue
            finally:
                r90.close()

            r180 = format_print_image(quad, size="6x6", mode="fill", rotation=180)
            try:
                self.assertGreater(r180.getpixel((450, 450))[0], 180)  # TL Yellow (R+G high)
                self.assertGreater(r180.getpixel((450, 450))[1], 180)
            finally:
                r180.close()

            r270 = format_print_image(quad, size="6x6", mode="fill", rotation=270)
            try:
                self.assertGreater(r270.getpixel((450, 450))[1], 160)  # TL Green
                self.assertLess(r270.getpixel((450, 450))[0], 80)
            finally:
                r270.close()

            # Zoom 2.0 + pan right (pan_x=+0.5) & down (pan_y=+0.5) brings TL(Red) to center!
            panned_fill = format_print_image(quad, size="6x6", mode="fill", zoom=2.0, pan_x=0.5, pan_y=0.5)
            try:
                c = panned_fill.getpixel((900, 900))
                self.assertGreater(c[0], 180)
                self.assertLess(c[1], 80)
                self.assertLess(c[2], 80)
            finally:
                panned_fill.close()

            # Fit mode with zoom=2.0 + pan keeps pure white 3% outer border
            panned_fit = format_print_image(quad, size="6x6", mode="fit", zoom=2.0, pan_x=-0.5, pan_y=-0.5)
            try:
                self.assertEqual(panned_fit.getpixel((5, 5)), (255, 255, 255))
                c = panned_fit.getpixel((900, 900))  # BR(Yellow) shifted to center
                self.assertGreater(c[0], 180)
                self.assertGreater(c[1], 180)
                self.assertLess(c[2], 80)
            finally:
                panned_fit.close()
        finally:
            quad.close()


class PrinterBackendAndQRTests(unittest.TestCase):
    def test_resolve_printer_name_and_status_decode(self) -> None:
        printers = ["Microsoft Print to PDF", "Mitsubishi CP-D80DW"]
        matched, is_fb = resolve_printer_name("CP-D80", printers, "Microsoft Print to PDF")
        self.assertEqual(matched, "Mitsubishi CP-D80DW")
        self.assertFalse(is_fb)

        fb, is_fb2 = resolve_printer_name("NonExistent", printers, "Microsoft Print to PDF")
        self.assertEqual(fb, "Microsoft Print to PDF")
        self.assertTrue(is_fb2)

        none_found, is_fb3 = resolve_printer_name("CP-D80", [], None)
        self.assertIsNone(none_found)
        self.assertTrue(is_fb3)

        self.assertEqual(decode_printer_status(0), "Ready")
        self.assertEqual(decode_printer_status(0x1), "Paused")
        self.assertIn("Paper Out", decode_printer_status(0x10))
        self.assertIn("Offline", decode_printer_status(0x80))

    def test_wifi_qr_payload_and_inline_svg(self) -> None:
        self.assertEqual(escape_wifi_field(r'A;B,C:D"E\F'), r'A\;B\,C\:D\"E\\F')
        self.assertEqual(
            build_wifi_payload("PhotoBooth", "print1234", "WPA"),
            "WIFI:T:WPA;S:PhotoBooth;P:print1234;;",
        )
        self.assertEqual(
            build_wifi_payload("OpenBooth", "", "WPA"),
            "WIFI:T:nopass;S:OpenBooth;;",
        )
        svg = generate_qr_svg("http://192.168.137.1")
        self.assertIn("<svg", svg)
        self.assertIn("<path", svg)
        self.assertIn("viewBox=", svg)
        self.assertNotIn("https://", svg)
        # Only the standard W3C SVG namespace should contain http://
        self.assertEqual(svg.replace('xmlns="http://www.w3.org/2000/svg"', "").count("http://"), 0)


class FlaskBoothIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp_dir = Path(self._tmp.name)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def _create_test_app(self, **overrides):
        cfg = {
            "ssid": "TestBooth",
            "wifi_password": "secret99",
            "host_url": "http://192.168.137.1",
            "port": 8080,
            "printer_name": "CP-D80",
            "admin_pin": "4321",
            "cooldown_seconds": 10,
            "dry_run": True,
            "event_photos_dir": str(self.tmp_dir / "event_photos"),
            "dry_run_prints_dir": str(self.tmp_dir / "dry_run_prints"),
            "secret_key": "test-secret-key",
        }
        cfg.update(overrides)
        app = create_app(config_overrides=cfg)
        app.config["TESTING"] = True
        self.addCleanup(app.extensions["booth"]["print_manager"].shutdown)
        return app

    def test_guest_page_offline_assets_and_qr_page(self) -> None:
        app = self._create_test_app()
        client = app.test_client()

        home = client.get("/")
        self.assertEqual(home.status_code, 200)
        html = home.get_data(as_text=True)
        self.assertNotRegex(html, re.compile(r'https?://', re.IGNORECASE))
        self.assertIn("/static/css/style.css", html)
        self.assertIn("/static/js/guest.js", html)

        qr_resp = client.get("/qr")
        self.assertEqual(qr_resp.status_code, 200)
        qr_html = qr_resp.get_data(as_text=True)
        self.assertEqual(qr_html.count("<svg "), 2)
        self.assertIn("TestBooth", qr_html)
        self.assertIn("secret99", qr_html)
        self.assertIn("http://192.168.137.1", qr_html)

    def test_upload_print_dry_run_and_cooldown_and_invalid_image(self) -> None:
        app = self._create_test_app(cooldown_seconds=10)
        client = app.test_client()

        # Invalid image should return 400 and NOT trigger cooldown
        bad_resp = client.post(
            "/api/print",
            data={"photo": (io.BytesIO(b"not an image"), "bad.jpg"), "mode": "fill"},
            content_type="multipart/form-data",
        )
        self.assertEqual(bad_resp.status_code, 400)

        # Valid landscape photo with EXIF Orientation 6 -> should save as portrait 1200x1800 @ 300 DPI
        jpg_bytes = _make_jpeg_bytes((800, 400), color=(40, 130, 200), exif_orientation=6)
        resp = client.post(
            "/api/print",
            data={"photo": (io.BytesIO(jpg_bytes), "phone.jpg"), "mode": "fit"},
            content_type="multipart/form-data",
        )
        self.assertEqual(resp.status_code, 202)
        payload = resp.get_json()
        self.assertEqual(payload["message"], "Sent to printer! Pick up your photo at the booth.")
        job_id = payload["job_id"]

        done = _wait_for_job_status(client, job_id, "printed")
        self.assertEqual(done["status"], "printed")

        archived_files = list((self.tmp_dir / "event_photos").glob(f"{job_id}.*"))
        self.assertEqual(len(archived_files), 1)
        thumb_file = self.tmp_dir / "event_photos" / "thumbs" / f"{job_id}.jpg"
        self.assertTrue(thumb_file.exists())

        dry_file = self.tmp_dir / "dry_run_prints" / f"{job_id}_fit.jpg"
        self.assertTrue(dry_file.exists())
        with Image.open(dry_file) as out_im:
            self.assertEqual(out_im.size, (1200, 1800))
            dpi = out_im.info.get("dpi")
            self.assertIsNotNone(dpi)
            self.assertEqual((round(dpi[0]), round(dpi[1])), (300, 300))

        # Immediate second request hits cooldown -> 429 with Retry-After
        spam_resp = client.post(
            "/api/print",
            data={"photo": (io.BytesIO(jpg_bytes), "phone2.jpg"), "mode": "fill"},
            content_type="multipart/form-data",
        )
        self.assertEqual(spam_resp.status_code, 429)
        self.assertIn("Retry-After", spam_resp.headers)

    def test_admin_auth_pause_resume_reprint_and_thumb(self) -> None:
        app = self._create_test_app(cooldown_seconds=0)
        client = app.test_client()

        # Unauthenticated admin APIs must fail with 401
        self.assertEqual(client.get("/api/admin/status").status_code, 401)
        self.assertEqual(client.post("/api/admin/pause").status_code, 401)

        # Wrong PIN
        wrong = client.post(
            "/admin/login",
            data={"pin": "0000"},
            headers={"Accept": "application/json"},
        )
        self.assertEqual(wrong.status_code, 401)

        # Correct PIN
        ok = client.post("/admin/login", data={"pin": "4321"}, follow_redirects=False)
        self.assertEqual(ok.status_code, 302)

        # Pause queue
        pause_resp = client.post("/api/admin/pause", json={"paused": True})
        self.assertEqual(pause_resp.status_code, 200)
        self.assertTrue(pause_resp.get_json()["paused"])

        # Upload photo while paused -> stays queued
        jpg_bytes = _make_jpeg_bytes((600, 900), color=(180, 70, 50))
        up = client.post(
            "/api/print",
            data={"photo": (io.BytesIO(jpg_bytes), "guest.jpg"), "mode": "fill"},
            content_type="multipart/form-data",
        )
        self.assertEqual(up.status_code, 202)
        job_id = up.get_json()["job_id"]
        time.sleep(0.35)

        status_paused = client.get("/api/admin/status").get_json()
        self.assertTrue(status_paused["paused"])
        self.assertEqual(status_paused["queue_count"], 1)

        # Resume -> prints job
        res_resp = client.post("/api/admin/pause", json={"paused": False})
        self.assertFalse(res_resp.get_json()["paused"])
        _wait_for_job_status(client, job_id, "printed")

        # Thumbnail endpoint serves valid image and blocks traversal
        thumb_resp = client.get(f"/admin/thumb/{job_id}.jpg")
        self.assertEqual(thumb_resp.status_code, 200)
        thumb_resp.close()
        self.assertIn(client.get("/admin/thumb/..%2Fconfig.json").status_code, (400, 404))

        # Reprint produces a second printed output in dry_run_prints/
        reprint_resp = client.post(f"/api/admin/reprint/{job_id}")
        self.assertEqual(reprint_resp.status_code, 202)
        reprint_id = reprint_resp.get_json()["id"]
        _wait_for_job_status(client, reprint_id, "printed")
        self.assertTrue((self.tmp_dir / "dry_run_prints" / f"{reprint_id}_fill.jpg").exists())

    def test_multi_size_copies_framing_api_and_reprint(self) -> None:
        app = self._create_test_app(cooldown_seconds=0, max_copies=5)
        client = app.test_client()

        home_html = client.get("/").get_data(as_text=True)
        for marker in (
            'data-size="2x6"',
            'data-size="4x6"',
            'data-size="6x6"',
            'data-size="6x8"',
            'id="zoom-slider"',
            'id="rotate-btn"',
            'id="mode-toggle-btn"',
            'id="reset-btn"',
            'id="change-btn"',
            'id="copies-value"',
        ):
            self.assertIn(marker, home_html)
        self.assertNotIn('id="flip-frame-btn"', home_html)

        jpg_bytes = _make_jpeg_bytes((800, 1200), color=(90, 150, 220))

        # Invalid size and copies rejected with 400
        self.assertEqual(
            client.post(
                "/api/print",
                data={"photo": (io.BytesIO(jpg_bytes), "a.jpg"), "size": "8x10"},
                content_type="multipart/form-data",
            ).status_code,
            400,
        )
        for bad_copies in ("0", "99"):
            self.assertEqual(
                client.post(
                    "/api/print",
                    data={"photo": (io.BytesIO(jpg_bytes), "a.jpg"), "copies": bad_copies},
                    content_type="multipart/form-data",
                ).status_code,
                400,
            )

        # Valid 6x8 landscape framed upload with 3 copies, zoom, pan, rotation=90
        resp = client.post(
            "/api/print",
            data={
                "photo": (io.BytesIO(jpg_bytes), "frame.jpg"),
                "size": "6x8",
                "mode": "fit",
                "orientation": "landscape",
                "zoom": "1.8",
                "pan_x": "0.25",
                "pan_y": "-0.1",
                "rotation": "90",
                "copies": "3",
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(resp.status_code, 202)
        data = resp.get_json()
        self.assertEqual(data["size"], "6x8")
        self.assertEqual(data["copies"], 3)
        job_id = data["job_id"]

        _wait_for_job_status(client, job_id, "printed")
        dry_file = self.tmp_dir / "dry_run_prints" / f"{job_id}_6x8_fit_x3.jpg"
        self.assertTrue(dry_file.exists())
        with Image.open(dry_file) as out_im:
            self.assertEqual(out_im.size, (2400, 1800))
            dpi = out_im.info.get("dpi")
            self.assertEqual((round(dpi[0]), round(dpi[1])), (300, 300))

        # Admin reprint preserves size/framing/rotation, with copies=1
        client.post("/admin/login", data={"pin": "4321"})
        reprint = client.post(f"/api/admin/reprint/{job_id}")
        self.assertEqual(reprint.status_code, 202)
        rj = reprint.get_json()
        self.assertEqual(rj["size"], "6x8")
        self.assertEqual(rj["copies"], 1)
        self.assertEqual(rj["orientation"], "landscape")
        self.assertEqual(rj["rotation"], 90)
        self.assertAlmostEqual(rj["zoom"], 1.8)
        self.assertAlmostEqual(rj["pan_x"], 0.25)
        _wait_for_job_status(client, rj["id"], "printed")
        self.assertTrue((self.tmp_dir / "dry_run_prints" / f"{rj['id']}_6x8_fit.jpg").exists())

    def test_overlay_and_caption_api_and_reprint(self) -> None:
        app = self._create_test_app(cooldown_seconds=0)
        client = app.test_client()

        ov_resp = client.get("/api/overlays")
        self.assertEqual(ov_resp.status_code, 200)
        ov_ids = [item["id"] for item in ov_resp.get_json()["overlays"]]
        self.assertGreaterEqual(len(ov_ids), 6)
        self.assertIn("merry-christmas", ov_ids)

        photo_buf = io.BytesIO()
        Image.new("RGB", (600, 900), (30, 120, 210)).save(photo_buf, format="JPEG")
        jpg_bytes = photo_buf.getvalue()

        # Invalid overlay id rejected
        bad_ov = client.post(
            "/api/print",
            data={"photo": (io.BytesIO(jpg_bytes), "a.jpg"), "overlay": "../etc"},
            content_type="multipart/form-data",
        )
        self.assertEqual(bad_ov.status_code, 400)

        # Non-PNG text_layer rejected
        bad_tl = client.post(
            "/api/print",
            data={
                "photo": (io.BytesIO(jpg_bytes), "a.jpg"),
                "text_layer": (io.BytesIO(jpg_bytes), "notpng.jpg"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(bad_tl.status_code, 400)

        # Valid upload with overlay + border caption + RGBA PNG text_layer
        tl_img = Image.new("RGBA", (1200, 1800), (0, 0, 0, 0))
        for x in range(520, 680):
            for y in range(1600, 1700):
                tl_img.putpixel((x, y), (220, 30, 30, 255))
        tl_buf = io.BytesIO()
        tl_img.save(tl_buf, format="PNG")
        tl_img.close()

        resp = client.post(
            "/api/print",
            data={
                "photo": (io.BytesIO(jpg_bytes), "party.jpg"),
                "size": "4x6",
                "mode": "fill",
                "orientation": "portrait",
                "overlay": "happy-birthday",
                "caption_text": "Party!",
                "caption_placement": "border",
                "caption_color": "#dc2626",
                "caption_size": "md",
                "text_layer": (io.BytesIO(tl_buf.getvalue()), "text_layer.png"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(resp.status_code, 202)
        job_id = resp.get_json()["job_id"]
        _wait_for_job_status(client, job_id, "printed")

        dry_file = self.tmp_dir / "dry_run_prints" / f"{job_id}_fill.jpg"
        self.assertTrue(dry_file.exists())
        with Image.open(dry_file) as out_im:
            self.assertEqual(out_im.size, (1200, 1800))
            # Top border is white, center shows blue photo, bottom strip shows red text layer mark
            self.assertEqual(out_im.getpixel((10, 10)), (255, 255, 255))
            c_px = out_im.getpixel((600, 750))
            self.assertGreater(c_px[2], 170)
            t_px = out_im.getpixel((600, 1650))
            self.assertGreater(t_px[0], 180)
            self.assertLess(t_px[1], 70)

        # Admin reprint preserves overlay and text_layer_filename
        client.post("/admin/login", data={"pin": "4321"})
        reprint = client.post(f"/api/admin/reprint/{job_id}")
        self.assertEqual(reprint.status_code, 202)
        rj = reprint.get_json()
        self.assertEqual(rj["overlay"], "happy-birthday")
        self.assertEqual(rj["caption_placement"], "border")
        self.assertEqual(rj["text_layer_filename"], f"{job_id}_text.png")
        _wait_for_job_status(client, rj["id"], "printed")
        self.assertTrue((self.tmp_dir / "dry_run_prints" / f"{rj['id']}_fill.jpg").exists())

    def test_last_photo_cookie_scoped_api(self) -> None:
        app = self._create_test_app(cooldown_seconds=0)
        client_a = app.test_client()
        client_b = app.test_client()

        # Fresh client without prior print
        empty_resp = client_a.get("/api/last-photo")
        self.assertEqual(empty_resp.status_code, 200)
        self.assertEqual(empty_resp.get_json(), {"available": False})
        self.assertEqual(client_a.get("/api/last-photo/image").status_code, 404)

        photo_buf = io.BytesIO()
        Image.new("RGB", (800, 600), (200, 90, 40)).save(photo_buf, format="JPEG")
        jpg_bytes = photo_buf.getvalue()

        resp = client_a.post(
            "/api/print",
            data={
                "photo": (io.BytesIO(jpg_bytes), "saved.jpg"),
                "size": "6x8",
                "mode": "fit",
                "orientation": "landscape",
                "zoom": "2.2",
                "pan_x": "0.15",
                "pan_y": "-0.2",
                "rotation": "90",
                "copies": "2",
                "overlay": "merry-christmas",
                "caption_text": "Ho Ho Ho",
                "caption_placement": "border",
                "caption_color": "#dc2626",
                "caption_size": "lg",
                "caption_font": "script",
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(resp.status_code, 202)
        job_id = resp.get_json()["job_id"]
        _wait_for_job_status(client_a, job_id, "printed")

        # Client A can retrieve its full saved settings & image
        last_resp = client_a.get("/api/last-photo")
        self.assertEqual(last_resp.status_code, 200)
        last_data = last_resp.get_json()
        self.assertTrue(last_data["available"])
        job = last_data["job"]
        self.assertNotIn("client_id", job)
        self.assertEqual(job["id"], job_id)
        self.assertEqual(job["size"], "6x8")
        self.assertEqual(job["mode"], "fit")
        self.assertEqual(job["orientation"], "landscape")
        self.assertAlmostEqual(job["zoom"], 2.2)
        self.assertAlmostEqual(job["pan_x"], 0.15)
        self.assertAlmostEqual(job["pan_y"], -0.2)
        self.assertEqual(job["rotation"], 90)
        self.assertEqual(job["copies"], 2)
        self.assertEqual(job["overlay"], "merry-christmas")
        self.assertEqual(job["caption_text"], "Ho Ho Ho")
        self.assertEqual(job["caption_placement"], "border")
        self.assertEqual(job["caption_color"], "#dc2626")
        self.assertEqual(job["caption_size"], "lg")
        self.assertEqual(job["caption_font"], "script")

        img_resp = client_a.get("/api/last-photo/image")
        self.assertEqual(img_resp.status_code, 200)
        self.assertEqual(img_resp.get_data(), jpg_bytes)
        img_resp.close()

        thumb_resp = client_a.get("/api/last-photo/thumb")
        self.assertEqual(thumb_resp.status_code, 200)
        thumb_resp.close()

        # Client B cannot access Client A's last photo
        b_resp = client_b.get("/api/last-photo")
        self.assertEqual(b_resp.status_code, 200)
        self.assertEqual(b_resp.get_json(), {"available": False})
        self.assertEqual(client_b.get("/api/last-photo/image").status_code, 404)


class OverlayDiscoveryAndCompositesTests(unittest.TestCase):
    def test_builtin_overlays_discover_and_have_transparent_centers(self) -> None:
        items = discover_overlays()
        ids = [item["id"] for item in items]
        for expected in (
            "merry-christmas",
            "happy-birthday",
            "happy-new-year",
            "celebrate",
            "love-hearts",
            "congrats",
        ):
            self.assertIn(expected, ids)

        for slug in ids[:6]:
            for size_key, (w, h), suffix in [
                ("4x6", (1200, 1800), ".png"),
                ("4x6", (1800, 1200), "--landscape.png"),
                ("6x6", (1800, 1800), "--square.png"),
                ("2x6", (600, 1800), "--strip.png"),
                ("2x6", (1800, 600), "--strip-landscape.png"),
            ]:
                p = resolve_overlay_path(slug, size=size_key, width=w, height=h)
                self.assertIsNotNone(p)
                self.assertTrue(p.name.endswith(suffix))
                with Image.open(p) as im:
                    self.assertEqual(im.mode, "RGBA")
                    self.assertEqual(im.size, (w, h))
                    self.assertEqual(im.getpixel((w // 2, h // 2))[3], 0)

        self.assertIsNone(resolve_overlay_path(""))
        with self.assertRaises(ValueError):
            resolve_overlay_path("../secret")
        with self.assertRaises(ValueError):
            resolve_overlay_path("does-not-exist")

    def test_format_print_image_with_overlay_and_captions(self) -> None:
        base = Image.new("RGB", (1200, 1800), (40, 140, 220))
        try:
            box = compute_layout_boxes(1200, 1800, "fill", border_caption=True)
            self.assertGreater(box[0], 0)
            self.assertLess(box[1] + box[3], 1800)

            out_border = format_print_image(
                base,
                size="4x6",
                mode="fill",
                orientation="portrait",
                overlay_id="merry-christmas",
                caption_text="Holiday 2026",
                caption_placement="border",
                caption_color="#111827",
            )
            try:
                self.assertEqual(out_border.size, (1200, 1800))
                self.assertEqual(out_border.getpixel((5, 5)), (255, 255, 255))
                center_px = out_border.getpixel((600, 750))
                self.assertGreater(center_px[2], 180)
            finally:
                out_border.close()

            out_img = format_print_image(
                base,
                size="4x6",
                mode="fill",
                orientation="portrait",
                overlay_id="congrats",
                caption_text="Cheers!",
                caption_placement="image",
                caption_color="#ffffff",
                caption_x=0.5,
                caption_y=0.5,
            )
            try:
                self.assertEqual(out_img.size, (1200, 1800))
            finally:
                out_img.close()
        finally:
            base.close()


class MdnsResponderTests(unittest.TestCase):
    def test_extract_select_and_packet_roundtrip(self) -> None:
        import socket
        import struct

        self.assertEqual(extract_mdns_hostname("http://print.local"), "print.local")
        self.assertEqual(extract_mdns_hostname("http://PRINT.LOCAL:8080/qr"), "print.local")
        self.assertIsNone(extract_mdns_hostname("http://192.168.137.1"))

        local_ips = ["10.99.99.1", "192.168.2.109", "192.168.137.1"]
        self.assertEqual(select_reply_ip("192.168.137.31", local_ips), "192.168.137.1")
        self.assertEqual(select_reply_ip("192.168.2.50", local_ips), "192.168.2.109")
        self.assertEqual(select_reply_ip("172.16.0.9", local_ips), "192.168.137.1")

        # Build valid query packet for print.local IN A
        query = struct.pack("!HHHHHH", 0x4242, 0x0000, 1, 0, 0, 0) + encode_dns_name("print.local") + struct.pack("!HH", 1, 1)
        txid, queries = parse_mdns_queries(query)
        self.assertEqual(txid, 0x4242)
        self.assertEqual(queries, [("print.local", 1, 1)])

        # Build response packet and confirm flags=0x8400, A record ends with 192.168.137.1, and parser ignores QR=1
        resp = build_mdns_a_response("print.local", "192.168.137.1", txid=0x4242, include_question=True)
        resp_txid, flags, qd, an, ns, ar = struct.unpack_from("!HHHHHH", resp, 0)
        self.assertEqual(resp_txid, 0x4242)
        self.assertEqual(flags, 0x8400)
        self.assertEqual((qd, an, ns, ar), (1, 1, 0, 0))
        self.assertTrue(resp.endswith(socket.inet_aton("192.168.137.1")))
        self.assertEqual(parse_mdns_queries(resp), (0x4242, []))


class HotspotDnsResponderTests(unittest.TestCase):
    """The hotspot DNS answer must be owned by the exact name asked (ICS got this wrong)."""

    @staticmethod
    def _query(name: str, qtype: int = 1, txid: int = 0x1234) -> bytes:
        import struct

        return struct.pack("!HHHHHH", txid, 0x0100, 1, 0, 0, 0) + encode_dns_name(name) + struct.pack("!HH", qtype, 1)

    @staticmethod
    def _answers(resp: bytes) -> tuple[int, list[tuple[str, int, int, bytes]]]:
        import struct

        from mdns_responder import decode_dns_name

        _txid, flags, _qd, an = struct.unpack_from("!HHHH", resp, 0)
        _q, off = decode_dns_name(resp, 12)
        off += 4
        out = []
        for _ in range(an):
            name, off = decode_dns_name(resp, off)
            rtype, _cls, ttl, rdlen = struct.unpack_from("!HHIH", resp, off)
            off += 10
            out.append((name, rtype, ttl, resp[off : off + rdlen]))
            off += rdlen
        return flags & 0xF, out

    def test_booth_names_answered_with_matching_owner_and_ttl(self) -> None:
        import socket

        from dns_responder import HotspotDnsResponder, booth_names

        names = booth_names("print.local")
        self.assertEqual(names, {"print.local", "print", "print.mshome.net"})
        calls: list[tuple[str, int]] = []
        dns = HotspotDnsResponder(names, resolver=lambda n, t: calls.append((n, t)) or (0, []))

        for asked in ("print.local", "PRINT.Local", "print", "print.mshome.net"):
            rcode, answers = self._answers(dns.answer(self._query(asked)))
            self.assertEqual(rcode, 0)
            self.assertEqual(len(answers), 1)
            owner, rtype, ttl, rdata = answers[0]
            self.assertEqual(owner, asked)  # exact echo of the question, not "print"
            self.assertEqual(rtype, 1)
            self.assertGreater(ttl, 0)
            self.assertEqual(rdata, socket.inet_aton("192.168.137.1"))

        # AAAA and HTTPS (65) for our own name: NOERROR with no records, never forwarded.
        for qtype in (28, 65):
            self.assertEqual(self._answers(dns.answer(self._query("print.local", qtype))), (0, []))
        self.assertEqual(calls, [])

    def test_other_names_go_to_system_resolver_and_garbage_is_ignored(self) -> None:
        import socket

        from dns_responder import HotspotDnsResponder

        fake_ip = socket.inet_aton("142.250.1.1")
        dns = HotspotDnsResponder(
            {"print.local"},
            resolver=lambda n, t: (0, [(1, fake_ip)]) if n == "google.com" else (3, []),
        )
        rcode, answers = self._answers(dns.answer(self._query("google.com")))
        self.assertEqual(rcode, 0)
        self.assertEqual(answers[0][0], "google.com")
        self.assertEqual(answers[0][3], fake_ip)
        self.assertEqual(self._answers(dns.answer(self._query("nope.invalid"))), (3, []))
        self.assertIsNone(dns.answer(b"\x00\x01"))
        q = self._query("print.local")
        self.assertIsNone(dns.answer(q[:2] + b"\x81\x80" + q[4:]))  # responses are ignored


if __name__ == "__main__":
    unittest.main()
