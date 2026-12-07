$ErrorActionPreference = 'Stop'

$BaseDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ConfigPath = Join-Path $BaseDir 'config.json'
$LogPath = Join-Path $BaseDir 'hotspot.log'

function Write-HotspotLog {
    param([string]$Message)
    $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    Add-Content -Encoding utf8 -Path $LogPath -Value "[$ts] $Message"
}

if ((Test-Path $LogPath) -and ((Get-Item $LogPath).Length -gt 524288)) {
    Set-Content -Encoding utf8 -Path $LogPath -Value "[$((Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))] Log rotated"
}

$ssid = 'PhotoBooth'
$passphrase = 'print1234'
if (Test-Path $ConfigPath) {
    try {
        $cfgJson = Get-Content -Raw -Encoding utf8 -Path $ConfigPath | ConvertFrom-Json
        if ($cfgJson.ssid) { $ssid = [string]$cfgJson.ssid }
        if ($cfgJson.wifi_password) { $passphrase = [string]$cfgJson.wifi_password }
    } catch {
        Write-HotspotLog "WARN: Failed reading config.json ($($_.Exception.Message)); using defaults"
    }
}

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
$null = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]
$null = [Windows.Networking.NetworkOperators.TetheringWiFiBand, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]
$null = [Windows.Networking.NetworkOperators.TetheringOperationStatus, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and -not $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
})[0]

function Await-WinRTOperation {
    param($WinRtTask, [Type]$ResultType)
    $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
}

function Await-WinRTAction {
    param($WinRtTask)
    $netTask = $asTaskAction.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
}

function Select-UpstreamProfile {
    $inet = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
    if ($inet) { return $inet }

    $profiles = [Windows.Networking.Connectivity.NetworkInformation]::GetConnectionProfiles()
    $loop = $profiles | Where-Object { $_.ProfileName -eq 'PhotoBoothLoopback' } | Select-Object -First 1
    if ($loop) { return $loop }

    $active = $profiles | Where-Object { [string]$_.GetNetworkConnectivityLevel() -ne 'None' } | Select-Object -First 1
    if ($active) { return $active }

    return ($profiles | Select-Object -First 1)
}

Write-HotspotLog "Starting Mobile Hotspot setup for SSID='$ssid'"

for ($attempt = 1; $attempt -le 5; $attempt++) {
    try {
        try {
            $svc = Get-Service -Name icssvc -ErrorAction SilentlyContinue
            if ($svc -and $svc.Status -ne 'Running') {
                Start-Service -Name icssvc -ErrorAction SilentlyContinue
            }
        } catch {}

        $profile = Select-UpstreamProfile
        if (-not $profile) {
            Write-HotspotLog "Attempt $attempt/5: No Windows connection profile found yet; retrying..."
            Start-Sleep -Seconds 3
            continue
        }

        Write-HotspotLog "Attempt $attempt/5: Using profile '$($profile.ProfileName)' (level=$($profile.GetNetworkConnectivityLevel()))"
        $tm = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($profile)

        $apCfg = $tm.GetCurrentAccessPointConfiguration()
        $needsConfig = (
            $apCfg.Ssid -ne $ssid -or
            $apCfg.Passphrase -ne $passphrase -or
            [string]$apCfg.Band -ne 'Auto'
        )

        if ($needsConfig -and $tm.TetheringOperationalState -eq 'On') {
            Write-HotspotLog "Stopping active hotspot to apply updated SSID/password/Auto band..."
            try {
                $stopRes = Await-WinRTOperation ($tm.StopTetheringAsync()) ([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult])
                Write-HotspotLog "StopTetheringAsync status=$($stopRes.Status)"
                Start-Sleep -Seconds 2
            } catch {
                Write-HotspotLog "WARN: StopTetheringAsync failed ($($_.Exception.Message))"
            }
        }

        if ($needsConfig) {
            $apCfg = $tm.GetCurrentAccessPointConfiguration()
            $apCfg.Ssid = $ssid
            $apCfg.Passphrase = $passphrase
            $apCfg.Band = [Windows.Networking.NetworkOperators.TetheringWiFiBand]::Auto
            Await-WinRTAction ($tm.ConfigureAccessPointAsync($apCfg))
        }

        if ($tm.TetheringOperationalState -ne 'On') {
            $res = Await-WinRTOperation ($tm.StartTetheringAsync()) ([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult])
            Write-HotspotLog "StartTetheringAsync status=$($res.Status) err=$($res.AdditionalErrorMessage)"
        }

        Start-Sleep -Seconds 4
        $curCfg = $tm.GetCurrentAccessPointConfiguration()
        $hotspotIp = ''
        try {
            foreach ($ni in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
                foreach ($ua in $ni.GetIPProperties().UnicastAddresses) {
                    if ($ua.Address.IPAddressToString -eq '192.168.137.1') {
                        $hotspotIp = '192.168.137.1'
                    }
                }
            }
        } catch {}
        Write-HotspotLog "STATE=$($tm.TetheringOperationalState) SSID=$($curCfg.Ssid) BAND=$($curCfg.Band) MAX_CLIENTS=$($tm.MaxClientCount) HOTSPOT_IP=$hotspotIp"

        if ($tm.TetheringOperationalState -eq 'On') {
            try {
                $hotspotNic = Get-NetIPAddress -IPAddress '192.168.137.1' -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -First 1
                if ($hotspotNic) {
                    $null = Set-NetIPInterface -InterfaceIndex $hotspotNic.InterfaceIndex -AddressFamily IPv4 -InterfaceMetric 5 -WeakHostReceive Enabled -WeakHostSend Enabled -ErrorAction SilentlyContinue
                    $null = Set-NetIPInterface -InterfaceIndex $hotspotNic.InterfaceIndex -AddressFamily IPv6 -InterfaceMetric 5 -ErrorAction SilentlyContinue
                    Write-HotspotLog "Set InterfaceMetric=5 and WeakHost on hotspot NIC idx=$($hotspotNic.InterfaceIndex)"
                }
                $null = Set-NetIPAddress -InterfaceAlias 'PhotoBoothLoopback' -IPAddress '10.99.99.1' -SkipAsSource $true -ErrorAction SilentlyContinue
                $null = Set-NetIPInterface -InterfaceAlias 'PhotoBoothLoopback' -AddressFamily IPv4 -InterfaceMetric 9999 -Forwarding Enabled -WeakHostReceive Enabled -WeakHostSend Enabled -ErrorAction SilentlyContinue
                $null = Disable-NetAdapterBinding -Name 'PhotoBoothLoopback' -ComponentID ms_tcpip6 -ErrorAction SilentlyContinue
                Write-HotspotLog 'Configured PhotoBoothLoopback metric=9999, SkipAsSource=True, WeakHost=Enabled, IPv6=Disabled'
                # UDP 53: our hotspot DNS responder (answers print.local correctly; ICS mangles it).
                # TCP 443: nothing listens, so allowing it makes Windows send an instant RST.
                # Browsers that try https:// first then fall back to http:// immediately
                # instead of hanging ~30s on a silently dropped SYN.
                foreach ($r in @(
                    @{ Name = 'PhotoBooth DNS UDP 53 In'; Protocol = 'UDP'; Port = 53 },
                    @{ Name = 'PhotoBooth HTTPS 443 Reset In'; Protocol = 'TCP'; Port = 443 }
                )) {
                    if (-not (Get-NetFirewallRule -DisplayName $r.Name -ErrorAction SilentlyContinue)) {
                        $null = New-NetFirewallRule -DisplayName $r.Name -Direction Inbound -Action Allow -Protocol $r.Protocol -LocalPort $r.Port -Profile Private,Public -ErrorAction SilentlyContinue
                        Write-HotspotLog "Added firewall rule '$($r.Name)'"
                    }
                }
            } catch {
                Write-HotspotLog "WARN: Metric adjustment failed ($($_.Exception.Message))"
            }
            exit 0
        }
    } catch {
        Write-HotspotLog "Attempt $attempt/5 failed: $($_.Exception.Message)"
    }

    if ($attempt -lt 5) {
        Start-Sleep -Seconds 3
    }
}

Write-HotspotLog 'ERROR: Mobile Hotspot did not reach On state after 5 attempts'
exit 1
