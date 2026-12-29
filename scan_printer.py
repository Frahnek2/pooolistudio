#!/usr/bin/env python3
"""
scan_printer.py

Scan for nearby BLE devices using Bleak, highlight anything that looks like a
PoooliPrint L1 printer, and connect to a user-selected device to list all GATT
services and characteristics (writable UUIDs are highlighted).

Usage:
    python scan_printer.py
"""

from __future__ import annotations

import asyncio
from typing import List

from bleak import BleakScanner, BleakClient

# Keywords that suggest a PoooliPrint L1 (or similar thermal printer).
PRINTER_KEYWORDS = ("poooli", "l1", "print", "thermal")


def _looks_like_printer(name: str | None) -> bool:
    if not name:
        return False
    low = name.lower()
    return any(kw in low for kw in PRINTER_KEYWORDS)


async def scan_and_list() -> None:
    print("Scanning for BLE devices... (this may take ~5 seconds)\n")
    devices = await BleakScanner.discover(timeout=5.0)

    if not devices:
        print("No BLE devices found. Make sure Bluetooth is on and the printer is discoverable.")
        return

    printer_devices: List = []
    other_devices: List = []

    for d in devices:
        if _looks_like_printer(d.name):
            printer_devices.append(d)
        else:
            other_devices.append(d)

    # Show likely printers first.
    if printer_devices:
        print("=== Likely PoooliPrint / thermal printers ===")
        for i, d in enumerate(printer_devices, 1):
            print(f"  [{i}] {d.name or 'Unknown'}  ({d.address})  <-- PRINTER")
        print()

    if other_devices:
        print("=== Other BLE devices ===")
        for i, d in enumerate(other_devices, len(printer_devices) + 1):
            print(f"  [{i}] {d.name or 'Unknown'}  ({d.address})")
        print()

    # Prompt user to select one.
    try:
        choice = int(input("Select a device number to inspect (or 0 to cancel): ").strip())
    except (ValueError, EOFError):
        print("Cancelled.")
        return

    if choice == 0:
        print("Cancelled.")
        return

    all_devices = printer_devices + other_devices
    if choice < 1 or choice > len(all_devices):
        print("Invalid selection.")
        return

    target = all_devices[choice - 1]
    print(f"\nConnecting to {target.name or 'Unknown'} ({target.address}) ...")

    try:
        async with BleakClient(target.address) as client:
            if not client.is_connected:
                print("Failed to connect.")
                return
            print("Connected.\n")

            services = await client.get_services()
            print(f"Found {len(services)} service(s):\n")

            for service in services:
                print(f"  Service: {service.uuid}")
                chars = service.characteristics
                if not chars:
                    print("    (no characteristics)")
                for ch in chars:
                    props = []
                    if ch.properties.read:
                        props.append("read")
                    if ch.properties.write:
                        props.append("WRITE")           # highlighted
                    if ch.properties.write_without_response:
                        props.append("WRITE_NO_RESP")   # highlighted
                    if ch.properties.notify:
                        props.append("notify")
                    if ch.properties.indicate:
                        props.append("indicate")

                    writable = "write" in props or "write_without_response" in ch.properties.__dict__ if False else (
                        ch.properties.write or ch.properties.write_without_response
                    )
                    marker = "  <-- WRITABLE (print target?)" if writable else ""
                    prop_str = ", ".join(props) if props else "—"
                    print(f"    Char: {ch.uuid}  [{prop_str}]{marker}")
                print()

    except Exception as exc:  # noqa: BLE001
        print(f"Error connecting/inspecting: {exc}")


def main() -> None:
    asyncio.run(scan_and_list())


if __name__ == "__main__":
    main()
