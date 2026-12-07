from __future__ import annotations

import io
import re
import qrcode
import qrcode.constants
import qrcode.image.svg


def escape_wifi_field(value: str) -> str:
    """Escape special characters in WIFI QR payload fields per ZXing specification."""
    return re.sub(r'([\\;,":])', r"\\\1", value)


def build_wifi_payload(ssid: str, password: str, security: str = "WPA") -> str:
    """Build standard Wi-Fi join QR payload string."""
    escaped_ssid = escape_wifi_field(ssid)
    if not password:
        return f"WIFI:T:nopass;S:{escaped_ssid};;"
    sec = (security or "WPA").upper()
    escaped_pw = escape_wifi_field(password)
    return f"WIFI:T:{sec};S:{escaped_ssid};P:{escaped_pw};;"


def generate_qr_svg(data: str) -> str:
    """Generate a crisp, self-contained inline SVG QR code string."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(data)
    qr.make(fit=True)

    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buffer = io.BytesIO()
    img.save(buffer)
    svg = buffer.getvalue().decode("utf-8")

    # Strip XML declaration if present and make SVG fluid inside its container
    svg = re.sub(r"<\?xml[^>]*\?>\s*", "", svg)
    svg = re.sub(r'\s+width="[^"]*"', "", svg, count=1)
    svg = re.sub(r'\s+height="[^"]*"', "", svg, count=1)
    svg = svg.replace("<svg ", '<svg width="100%" height="100%" ', 1)
    return svg
