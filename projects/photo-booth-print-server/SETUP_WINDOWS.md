# Windows 10 Pro Mini PC Setup Guide (Mitsubishi CP-D80DW)

Everything below works headlessly over SSH (or locally in PowerShell/Command Prompt) on your Windows 10 Pro mini PC.

---

## 1. Find the Windows IP & Copy Files From Your Mac

In your **existing Windows SSH session**, run:

```cmd
ipconfig
```

Look for the active `IPv4 Address` (for example `192.168.1.50`), and check your Windows username:

```cmd
whoami
```

Then from a **new terminal tab on your Mac**, copy the project folder (skipping your Mac `.venv` and test outputs):

```bash
rsync -av --exclude '.venv' --exclude '__pycache__' --exclude 'dry_run_prints' --exclude 'event_photos' --exclude 'config.json' \
  projects/photo-booth-print-server/ \
  <WINDOWS_USER>@<WINDOWS_IP>:C:/photo-booth/
```

*(Or use `scp -r` if `rsync` is not installed on Windows, then delete `.venv` if copied.)*

---

## 2. Create `.venv` and Install Dependencies on Windows 10

Open PowerShell or Command Prompt (or run via SSH) inside `C:\photo-booth`:

```powershell
cd C:\photo-booth
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

If using `cmd.exe` instead of PowerShell:

```cmd
cd /d C:\photo-booth
python -m venv .venv
.venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r requirements.txt
```

> **Note:** On Windows, `requirements.txt` automatically installs `pywin32`.
> - If `win32print` fails to import after installing, run:
>   ```cmd
>   .venv\Scripts\python.exe .venv\Scripts\pywin32_postinstall.py -install
>   ```
> - If `import win32ui` reports a missing DLL (`mfc140u.dll`) on a clean Windows 10 install, install the **Microsoft Visual C++ 2015–2022 Redistributable (x64)**:
>   ```cmd
>   curl.exe --ssl-no-revoke -fSL -o %TEMP%\vc_redist.x64.exe https://aka.ms/vs/17/release/vc_redist.x64.exe && %TEMP%\vc_redist.x64.exe /install /quiet /norestart
>   ```

---

## 3. Configure Printer & `config.json`

Connect and power on the **Mitsubishi CP-D80DW** via USB (ensure the official Mitsubishi Windows driver is installed and 4x6 paper is set as the printer default in **Printers & Scanners -> Printing Preferences**).

List installed Windows printer names via PowerShell:

```powershell
Get-Printer | Select-Object Name, PrinterStatus, Default
```

On first setup, copy `config.example.json` to `config.json` (it is git-ignored, so your real Wi-Fi password and PIN never get committed). Edit `C:\photo-booth\config.json` as needed:
- `"printer_name"`: substring matching the Mitsubishi driver (default `"CP-D80"` matches `"Mitsubishi CP-D80DW"`).
- `"ssid"` and `"wifi_password"`: match your Windows Mobile Hotspot or router Wi-Fi credentials (used on `/qr`).
- `"host_url"`: `"http://192.168.137.1"` when using Windows 10 Mobile Hotspot, or `"http://<MINI_PC_IP>"` on a dedicated router.
- `"admin_pin"`: change `"1234"` before your event.
- `"dry_run"`: keep `false` for live printing (or set `true` to test on Windows without consuming ribbon/paper).

---

## 4. Allow Inbound TCP Port 80 in Windows Defender Firewall

Run in an **Administrator PowerShell**:

```powershell
New-NetFirewallRule -DisplayName "PhotoBooth HTTP Port 80" -Direction Inbound -Protocol TCP -LocalPort 80 -Profile Private,Public -Action Allow
```

Or via **Administrator Command Prompt (`netsh`)**:

```cmd
netsh advfirewall firewall add rule name="PhotoBooth HTTP Port 80" dir=in action=allow protocol=TCP localport=80 profile=private,public
```

Verify nothing else (such as IIS or World Wide Web Publishing Service) is already bound to port 80:

```cmd
netstat -ano | findstr :80
```

### Hotspot name resolution (`http://print.local`)

`start_hotspot.ps1` also adds these rules automatically. To add them by hand:

```powershell
New-NetFirewallRule -DisplayName "PhotoBooth DNS UDP 53 In" -Direction Inbound -Protocol UDP -LocalPort 53 -Profile Private,Public -Action Allow
New-NetFirewallRule -DisplayName "PhotoBooth HTTPS 443 Reset In" -Direction Inbound -Protocol TCP -LocalPort 443 -Profile Private,Public -Action Allow
```

Why (found by packet capture, 2026-12-07):
- Phones on the hotspot ask for `print.local` with ordinary **unicast DNS to 192.168.137.1:53**, not mDNS.
  Windows ICS's DNS proxy answers with records named `print.` instead of `print.local.` (TTL 0),
  so Android discards the answer and the page never loads.
- `dns_responder.py` (started by `app.py` on Windows) binds `192.168.137.1:53`, which takes priority
  over ICS's wildcard `0.0.0.0:53`. It answers `print.local`, `print` and `print.mshome.net` itself and
  resolves every other name through Windows' resolver. ICS still handles DHCP.
- Nothing listens on 443. Allowing it makes Windows refuse the connection right away, so browsers that try
  `https://` first (Samsung Internet, Chrome) fall back to `http://` instead of hanging on a dropped SYN.

Check it's working: `netstat -ano -p UDP | findstr :53` should list `192.168.137.1:53`. `booth.log` logs
`dns_responder: DNS print.local ... from 192.168.137.x` for each phone lookup.

---

## 5. Auto-Start on Boot (`shell:startup`)

### Option A: One-Liner (works directly over SSH)

Run in PowerShell:

```powershell
$WshShell = New-Object -ComObject WScript.Shell
$StartupDir = [Environment]::GetFolderPath('Startup')
$Shortcut = $WshShell.CreateShortcut("$StartupDir\PhotoBooth.lnk")
$Shortcut.TargetPath = "C:\photo-booth\start_booth.bat"
$Shortcut.WorkingDirectory = "C:\photo-booth"
$Shortcut.WindowStyle = 7
$Shortcut.Save()
```

### Option B: Windows GUI

1. Right-click `C:\photo-booth\start_booth.bat` -> **Create shortcut**.
2. Press `Win + R`, type `shell:startup`, and press **Enter**.
3. Move the shortcut into that Startup folder.

---

## 6. Recommended Mini PC Event Settings (Hotspot & Power)

Keep the Celeron mini PC awake for the full event (run in Administrator Command Prompt):

```cmd
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
```

If using **Windows 10 Mobile Hotspot** (`192.168.137.1`):
1. Open **Settings -> Network & Internet -> Mobile hotspot**.
2. Set **Network name** (`ssid`) and **Network password** (`wifi_password`) to match `config.json`.
3. Turn Mobile hotspot **On** (Windows serves guests at `192.168.137.1`).

---

## 7. Start, Verify & Check Logs

Launch the server immediately:

```cmd
cd /d C:\photo-booth
start_booth.bat
```

Check the log file:

```powershell
Get-Content C:\photo-booth\booth.log -Tail 40 -Wait
```

Open on the mini PC or from a phone on the Wi-Fi:
- Guest upload page: `http://192.168.137.1/` (or `http://<WINDOWS_IP>/`)
- Admin dashboard: `http://192.168.137.1/admin`
- Printable 2-step QR sign: `http://192.168.137.1/qr`
