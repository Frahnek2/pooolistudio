# PoooliPrint L1 Morning Briefing Automation

Automate daily 7:00 AM thermal receipt prints to a PoooliPrint L1 mini thermal
printer (384 px wide, 200 DPI, 1-bit monochrome) over Bluetooth Low Energy.

This is a lightweight Python companion to the PoooliStudio React web app.
Where PoooliStudio uses Web Bluetooth in the browser, this project uses
[Bleak](https://bleak.readthedocs.io/) for native Python BLE access.

---

## Project structure

```
pooolistudio/
├── requirements.txt        # Python dependencies
├── scan_printer.py         # BLE discovery: find address + writable UUID
├── morning_print.py        # Render + print (or dry-run) the receipt
├── config.json             # Your configuration (create this — see below)
├── preview.png             # Generated receipt preview (created at runtime)
├── README.md               # This file
```

---

## Prerequisites

- Python 3.8 or newer
- `pip` (comes with Python)
- A PoooliPrint L1 printer powered on and in pairing/discovery mode
- Bluetooth enabled on your computer
- Chrome/Edge is **not** required — this uses native Python BLE via Bleak

---

## Step 1: Create a virtual environment and install dependencies

### macOS / Linux

```bash
cd /home/frasnek/Documents/pooolistudio
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### Windows

```bash
cd path\to\pooolistudio
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

> **Note:** On Linux you may need the `bluez` system package installed
> (`sudo apt install bluez` on Debian/Ubuntu) and Bluetooth must not be
> blocked by `rfkill`.

---

## Step 2: Scan for your printer

Run the scanner to discover your PoooliPrint L1's BLE address and writable
characteristic UUID:

```bash
python scan_printer.py
```

### What the scanner does

1. Scans for nearby BLE devices for ~5 seconds.
2. Highlights anything with "poooli", "l1", or "print" in the name.
3. Lets you select a device by number.
4. Connects and lists every GATT service and characteristic.
5. Marks writable characteristics with `<-- WRITABLE (print target?)`.

### What to write down

From the scanner output, note:

| Item | Example | Where to find it |
|------|---------|------------------|
| Printer address | `A4:C1:38:12:34:56` | Next to the device name |
| Write characteristic UUID | `0000ffe1-0000-1000-8000-00805f9b34fb` | Marked as WRITABLE |

> On macOS the address looks like `A4:C1:38:xx:xx:xx`. On Windows it may be
> a longer UUID string.

---

## Step 3: Create `config.json`

Create a file named `config.json` in the project root with your settings:

```json
{
  "printer_address": "A4:C1:38:12:34:56",
  "write_uuid": "0000ffe1-0000-1000-8000-00805f9b34fb",
  "weather": {
    "city": "San Francisco",
    "latitude": 37.7749,
    "longitude": -122.4194,
    "units": "metric"
  },
  "greeting": "Good morning!",
  "notifications": [
    "Team standup at 9:00 AM",
    "Submit expense reports by Friday",
    "Call mom — her birthday is tomorrow"
  ],
  "include_quote": true,
  "include_mini_sudoku": false,
  "print_time": "07:00"
}
```

### Field reference

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `printer_address` | string | Yes (for printing) | BLE address from `scan_printer.py` |
| `write_uuid` | string | Yes (for printing) | Writable characteristic UUID |
| `weather.city` | string | No | Display name only (lat/lon drive the API) |
| `weather.latitude` | number | Yes | Latitude for Open-Meteo API |
| `weather.longitude` | number | Yes | Longitude for Open-Meteo API |
| `weather.units` | string | No | `"metric"` (default) or `"imperial"` |
| `greeting` | string | No | Custom greeting text |
| `notifications` | array | No | List of reminder strings printed as checkboxes |
| `include_quote` | boolean | No | Print a daily motivational quote |
| `include_mini_sudoku` | boolean | No | Reserved for future Sudoku block |
| `print_time` | string | No | Displayed time (e.g. `"07:00"`) |

---

## Step 4: Test with dry-run (no Bluetooth)

Generate `preview.png` without connecting to the printer:

```bash
python morning_print.py --dry-run
```

This will:
1. Fetch live weather from Open-Meteo (free, no API key needed).
2. Render the receipt to a 384 px wide 1-bit image.
3. Save it as `preview.png`.

Open `preview.png` to inspect the layout. Adjust `config.json` as needed
until it looks right.

---

## Step 5: Print for real

```bash
python morning_print.py
```

This will:
1. Fetch weather.
2. Render the receipt and save `preview.png`.
3. Connect to your printer via BLE.
4. Send the packed 1-bit bytes to the writable characteristic.

You should see the receipt print on the PoooliPrint L1.

---

## Scheduling daily at 7:00 AM

### macOS / Linux (cron)

Edit your crontab:

```bash
crontab -e
```

Add this line (adjust the paths to match your setup):

```cron
0 7 * * * /home/frasnek/Documents/pooolistudio/.venv/bin/python /home/frasnek/Documents/pooolistudio/morning_print.py >> /home/frasnek/Documents/pooolistudio/morning_print.log 2>&1
```

This runs every day at 7:00 AM and appends output to `morning_print.log`.

### Windows (Task Scheduler)

1. Open **Task Scheduler** → **Create Basic Task**.
2. **Name:** `Poooli Morning Briefing`
3. **Trigger:** Daily, start at **7:00 AM**.
4. **Action:** Start a program.
5. **Program/script:**
   ```
   C:\Users\You\pooolistudio\.venv\Scripts\python.exe
   ```
6. **Add arguments:**
   ```
   C:\Users\You\pooolistudio\morning_print.py
   ```
7. **Start in:**
   ```
   C:\Users\You\pooolistudio
   ```
8. Finish, then open task properties and check **"Run whether user is logged
   on or not"** if you want it to run without you being logged in.

---

## Troubleshooting

| Problem | Likely cause | Fix |
|---------|-------------|-----|
| `No BLE devices found` | Bluetooth off or printer not discoverable | Turn on Bluetooth, put printer in pairing mode, move closer |
| `Failed to connect` | Wrong address or printer asleep | Re-run `scan_printer.py`, verify address, wake printer |
| Write fails silently | Wrong `write_uuid` | Re-run scanner, pick a characteristic marked WRITABLE |
| `preview.png` looks blank | Contrast/threshold issue | Check `config.json` — image should be black-on-white 1-bit |
| `module not found: bleak` | Dependencies not installed | `pip install -r requirements.txt` inside the venv |
| `permission denied` on Linux | BlueZ permissions | Run with `sudo` or add your user to the `bluetooth` group |

---

## Relationship to PoooliStudio

PoooliStudio (the React + Vite web app in this same repo) uses **Web Bluetooth**
in the browser to connect to the printer. This Python project uses **Bleak**
for native BLE access. They are independent:

- Use PoooliStudio for interactive design and one-off prints from Chrome.
- Use this Python project for automated, scheduled morning prints without a
  browser.

Both write to the same PoooliPrint L1 printer using the same 384 px, 200 DPI,
1-bit monochrome format.
