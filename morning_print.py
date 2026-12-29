#!/usr/bin/env python3
"""
morning_print.py

Generate and (optionally) print a daily 7:00 AM thermal receipt for the
PoooliPrint L1 mini thermal printer (384 px wide, 200 DPI, 1-bit monochrome).

Reads configuration from config.json, fetches live weather from Open-Meteo,
renders a crisp receipt image with Pillow, saves preview.png for inspection,
and sends the packed 1-bit bytes to the printer over BLE via Bleak.

Usage:
    python morning_print.py              # render + print (if config has address)
    python morning_print.py --dry-run    # render preview.png only, no Bluetooth
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

import requests
from PIL import Image, ImageDraw, ImageFont
from bleak import BleakClient

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

RECEIPT_WIDTH_PX = 384          # 48 mm @ 200 DPI
BYTES_PER_ROW = RECEIPT_WIDTH_PX // 8   # 48 bytes per row
CHUNK_SIZE = 64               # BLE write chunk size

CONFIG_PATH = Path("config.json")
PREVIEW_PATH = Path("preview.png")

OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast"

# Simple mapping of WMO weather codes -> short text.
WEATHER_CODES: dict[int, str] = {
    0: "Clear",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Thunderstorm with heavy hail",
}

# ---------------------------------------------------------------------------
# Config loading
# ---------------------------------------------------------------------------


def load_config(path: Path = CONFIG_PATH) -> dict[str, Any]:
    if not path.exists():
        print(f"ERROR: {path} not found. Create it first (see README).")
        sys.exit(1)
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------------------
# Weather fetch (Open-Meteo)
# ---------------------------------------------------------------------------


def fetch_weather(
    latitude: float,
    longitude: float,
    units: str = "metric",
) -> dict[str, Any]:
    """
    Fetch today's forecast from the free Open-Meteo API.

    Returns a dict with: current_temp, high, low, precip_prob, condition.
    """
    temp_unit = "celsius" if units == "metric" else "fahrenheit"
    wind_unit = "kmh" if units == "metric" else "mph"
    precip_unit = "mm" if units == "metric" else "inch"

    params: dict[str, Any] = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,precipitation_probability,weather_code",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        "temperature_unit": temp_unit,
        "wind_speed_unit": wind_unit,
        "precipitation_unit": precip_unit,
        "timezone": "auto",
    }

    try:
        resp = requests.get(OPEN_METEO_BASE, params=params, timeout=15)
        resp.raise_for_status()
        data = resp.json()
    except Exception as exc:  # noqa: BLE001
        print(f"Weather fetch failed: {exc}")
        return {
            "current_temp": None,
            "high": None,
            "low": None,
            "precip_prob": None,
            "condition": "Unavailable",
        }

    current = data.get("current", {})
    daily = data.get("daily", {})

    code = current.get("weather_code")
    condition = WEATHER_CODES.get(int(code), "Unknown") if code is not None else "Unknown"

    return {
        "current_temp": current.get("temperature_2m"),
        "high": daily.get("temperature_2m_max", [None])[0],
        "low": daily.get("temperature_2m_min", [None])[0],
        "precip_prob": current.get("precipitation_probability")
        or daily.get("precipitation_probability_max", [None])[0],
        "condition": condition,
    }


# ---------------------------------------------------------------------------
# Receipt rendering (Pillow, 1-bit monochrome)
# ---------------------------------------------------------------------------


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    """Load a monospace-ish TTF, falling back to the default bitmap font."""
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
        "/System/Library/Fonts/Menlo.ttc",
        "/System/Library/Fonts/Courier New.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except (OSError, IOError):
            continue
    return ImageFont.load_default()


def _wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_px: int) -> list[str]:
    """Word-wrap text so it fits within max_px pixels."""
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        test = f"{current} {word}".strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] - bbox[0] <= max_px:
            current = test
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def render_receipt(config: dict[str, Any], weather: dict[str, Any]) -> Image.Image:
    """
    Render a 1-bit monochrome receipt image (384 px wide, variable height).

    Blocks included (based on config toggles):
      - Header: date + greeting + dashed divider
      - Weather: temp, high/low, precip chance
      - Notifications: checkbox list with word wrapping
      - Optional: daily quote
    """
    margin = 24
    content_w = RECEIPT_WIDTH_PX - margin * 2
    font_small = _load_font(14, bold=False)
    font_bold = _load_font(16, bold=True)
    font_header = _load_font(22, bold=True)

    # Tall buffer; we measure first, then crop to exact height.
    buffer_h = 2400
    img = Image.new("1", (RECEIPT_WIDTH_PX, buffer_h), color=1)  # 1 = white
    draw = ImageDraw.Draw(img)

    y = 18

    # ---- Header ----
    now = datetime.now()
    date_str = now.strftime("%A, %B %d, %Y")
    time_str = now.strftime("%I:%M %p")
    greeting = config.get("greeting", "Good morning!")

    draw.text((margin, y), date_str, font=font_header, fill=0)
    y += font_header.getbbox(date_str)[3] + 4
    draw.text((margin, y), time_str, font=font_small, fill=0)
    y += font_small.getbbox(time_str)[3] + 4
    draw.text((margin, y), greeting, font=font_bold, fill=0)
    y += font_bold.getbbox(greeting)[3] + 10

    # dashed divider
    dash_x = margin
    while dash_x < margin + content_w:
        draw.line([(dash_x, y), (min(dash_x + 6, margin + content_w), y)], fill=0, width=2)
        dash_x += 12
    y += 16

    # ---- Weather block ----
    if weather.get("condition"):
        draw.text((margin, y), "WEATHER", font=font_bold, fill=0)
        y += font_bold.getbbox("WEATHER")[3] + 6

        city = config.get("weather", {}).get("city", "")
        if city:
            draw.text((margin, y), city, font=font_small, fill=0)
            y += font_small.getbbox(city)[3] + 4

        parts: list[str] = []
        if weather.get("current_temp") is not None:
            parts.append(f"Now: {weather['current_temp']:.0f}°")
        if weather.get("high") is not None and weather.get("low") is not None:
            parts.append(f"{weather['low']:.0f}° / {weather['high']:.0f}°")
        if weather.get("precip_prob") is not None:
            parts.append(f"Rain: {weather['precip_prob']:.0f}%")
        if weather.get("condition"):
            parts.append(weather["condition"])

        if parts:
            draw.text((margin, y), "  ·  ".join(parts), font=font_small, fill=0)
            y += font_small.getbbox("  ·  ".join(parts))[3] + 12

    y += 8

    # ---- Notifications block ----
    notifications: list[str] = config.get("notifications", [])
    if notifications:
        draw.text((margin, y), "TODAY", font=font_bold, fill=0)
        y += font_bold.getbbox("TODAY")[3] + 6

        for item in notifications:
            draw.text((margin, y), "☐", font=font_small, fill=0)
            wrapped = _wrap_text(draw, item, font_small, content_w - 22)
            draw.text((margin + 22, y), wrapped[0], font=font_small, fill=0)
            y += font_small.getbbox(wrapped[0])[3] + 2
            for extra in wrapped[1:]:
                draw.text((margin + 22, y), extra, font=font_small, fill=0)
                y += font_small.getbbox(extra)[3] + 2
        y += 6

    # ---- Optional quote / mini-sudoku ----
    if config.get("include_quote"):
        quotes = [
            "The secret of getting ahead is getting started. — Mark Twain",
            "Do what you can, with what you have, where you are. — Theodore Roosevelt",
            "It always seems impossible until it's done. — Nelson Mandela",
        ]
        import random
        quote = quotes[datetime.now().day % len(quotes)]

        draw.text((margin, y), "QUOTE", font=font_bold, fill=0)
        y += font_bold.getbbox("QUOTE")[3] + 6
        wrapped = _wrap_text(draw, quote, font_small, content_w)
        for line in wrapped:
            draw.text((margin, y), line, font=font_small, fill=0)
            y += font_small.getbbox(line)[3] + 2
        y += 8

    # Crop to actual used height + small bottom padding.
    final_h = min(buffer_h, y + 30)
    img = img.crop((0, 0, RECEIPT_WIDTH_PX, final_h))
    return img


# ---------------------------------------------------------------------------
# Bluetooth packet builder + send
# ---------------------------------------------------------------------------


def build_printer_packets(image: Image.Image) -> list[bytes]:
    """
    Convert a 1-bit Pillow image into row-packed bytes (48 bytes per row,
    MSB first). Each row becomes one packet of BYTES_PER_ROW bytes.

    This builder is clearly isolated so you can tweak framing for ESC/POS
    or Poooli L1 packet headers without touching the rest of the code.
    """
    if image.mode != "1":
        image = image.convert("1")

    width, height = image.size
    if width != RECEIPT_WIDTH_PX:
        raise ValueError(f"Image width must be {RECEIPT_WIDTH_PX} px, got {width}")

    pixels = image.load()
    packets: list[bytes] = []

    for y in range(height):
        row_bytes = bytearray(BYTES_PER_ROW)
        for bx in range(BYTES_PER_ROW):
            byte = 0
            for b in range(8):
                x = bx * 8 + b
                if x < width:
                    # PIL mode "1": 0 = black, 255 = white. Set bit if black.
                    if pixels[x, y] == 0:
                        byte |= 1 << (7 - b)
            row_bytes[bx] = byte
        packets.append(bytes(row_bytes))

    return packets


async def send_to_printer(image: Image.Image, address: str, write_uuid: str) -> None:
    """
    Send the rendered receipt to the PoooliPrint L1 over BLE.

    Packets are sent in ~64-byte chunks with a small delay between chunks
    to avoid BLE buffer overflow.
    """
    packets = build_printer_packets(image)
    total_bytes = sum(len(p) for p in packets)

    print(f"Connecting to {address} ...")
    async with BleakClient(address) as client:
        if not client.is_connected:
            print("Failed to connect to printer.")
            return
        print("Connected. Sending ...")

        sent = 0
        for pi, packet in enumerate(packets):
            # Split each row packet into CHUNK_SIZE chunks.
            for i in range(0, len(packet), CHUNK_SIZE):
                chunk = packet[i:i + CHUNK_SIZE]
                await client.write_gatt_char(write_uuid, chunk)
                sent += len(chunk)

            if (pi + 1) % 10 == 0 or (pi + 1) == len(packets):
                print(f"  Sent {pi + 1}/{len(packets)} rows ({sent}/{total_bytes} bytes)")

        await asyncio.sleep(0.2)
        print(f"Done: {total_bytes} bytes sent to printer.")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main() -> None:
    parser = argparse.ArgumentParser(description="Print a morning briefing receipt to PoooliPrint L1.")
    parser.add_argument("--dry-run", action="store_true", help="Generate preview.png only, do not connect to Bluetooth.")
    args = parser.parse_args()

    config = load_config()

    # Weather.
    weather_cfg = config.get("weather", {})
    lat = weather_cfg.get("latitude")
    lon = weather_cfg.get("longitude")
    units = weather_cfg.get("units", "metric")

    if lat is None or lon is None:
        print("ERROR: config.json weather.latitude/longitude are required.")
        sys.exit(1)

    print("Fetching weather from Open-Meteo ...")
    weather = fetch_weather(float(lat), float(lon), units)
    print(f"  {weather['condition']} · {weather['current_temp']:.0f}° · "
          f"{weather['low']:.0f}°/{weather['high']:.0f}° · rain {weather['precip_prob']:.0f}%")

    # Render.
    print("Rendering receipt ...")
    image = render_receipt(config, weather)
    image.save(PREVIEW_PATH)
    print(f"Saved preview to {PREVIEW_PATH}")

    if args.dry_run:
        print("Dry run complete. Inspect preview.png, then run without --dry-run to print.")
        return

    # Print.
    address = config.get("printer_address")
    write_uuid = config.get("write_uuid")
    if not address or not write_uuid:
        print("ERROR: config.json printer_address and write_uuid are required for printing.")
        print("Run scan_printer.py to discover them.")
        sys.exit(1)

    import asyncio
    asyncio.run(send_to_printer(image, address, write_uuid))


if __name__ == "__main__":
    main()
