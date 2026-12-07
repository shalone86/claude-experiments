# photo-booth-print-server

An offline Wi-Fi photo booth print station. A Windows 10 mini PC runs its own **PhotoBooth** hotspot.
Guests join it, open **http://print.local** on their phone, pick a photo, add a frame or caption,
and it prints on a USB Mitsubishi dye-sub printer (CP-D90DW). No internet needed at the event.

## Status and next steps

- **Status:** Working at events. Guests can reach `http://print.local` (and `http://192.168.137.1`)
  from a phone on the hotspot, and real prints work.
- **Last worked on:** 2026-12-07. Fixed `http://print.local` on the hotspot. A packet capture showed
  phones send it as unicast DNS to the hotspot gateway. Windows ICS's DNS proxy answered with the wrong
  name, so Android dropped the answer. Added `dns_responder.py`, which takes over `192.168.137.1:53` and
  answers it correctly. Also allowed TCP 443 so https-first browsers fall straight back to http.
  Moved the project into this repo.
- **Next steps:**
  1. Test `http://print.local` from an iPhone too (only a Galaxy S25 Ultra has been tested so far).
  2. Test fully offline (home Wi-Fi off) to confirm phones stay on the hotspot and the page still loads.
  3. Optional speed-up: swap the 5400 rpm hard drive for a 2.5" SATA SSD (RAM is not the bottleneck).

## How it works

| Piece | File | Notes |
|---|---|---|
| Web app (guest page, admin, QR) | `app.py`, `templates/`, `static/` | Flask served by Waitress on port 80 (IPv4 + IPv6) |
| Printing | `printer_backend.py`, `print_queue.py`, `image_processor.py` | 300 DPI layouts for 2x6, 4x6, 6x6, 6x8; set `dry_run` to save images instead of printing |
| Frames and captions | `overlays.py`, `generate_overlays.py`, `static/overlays/` | |
| Hotspot | `start_hotspot.ps1` | Starts Windows Mobile Hotspot at boot and adds the firewall rules |
| `print.local` for phones on the hotspot | `dns_responder.py` | Unicast DNS on `192.168.137.1:53` (what Android actually uses) |
| `print.local` on other LANs | `mdns_responder.py` | Multicast DNS on UDP 5353 |
| Settings | `config.json` (git-ignored) | Copy `config.example.json` to start |

## Setup

Full Windows setup is in [SETUP_WINDOWS.md](SETUP_WINDOWS.md): copying files, creating the venv, printer
and config, firewall rules, scheduled tasks and the hotspot.

Run tests on a Mac (dry-run only, nothing prints):

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

```bash
.venv/bin/python3 -m unittest discover -s tests -v
```

**Never** `POST /api/print` against the live booth PC while testing. It uses real paper and ribbon.
