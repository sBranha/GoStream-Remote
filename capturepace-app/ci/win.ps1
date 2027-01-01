$bad = 0; function Ok($n, $v) { if ($v) { "PASS $n" } else { "FAIL $n"; $script:bad++ } }
$dir = 'C:\Program Files\Photo Import\CapturePace'; $exe = "$dir\CapturePace.exe"; $data = "$env:APPDATA\CapturePace"
function Ver { (Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\408e7025-2322-56ce-8750-7f3c75a07048','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\408e7025-2322-56ce-8750-7f3c75a07048' -ErrorAction SilentlyContinue | Select-Object -First 1).DisplayVersion }
function Shut { Get-Process CapturePace, CameraHelper -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2 }
function Swap { foreach ($i in 1..15) { try { Copy-Item fake.exe "$dir\resources\helper\CameraHelper.exe" -Force -ErrorAction Stop; return } catch { Shut } }; Ok "swapped the helper" $false }
function Run { Start-Process $exe '--remote-debugging-port=9333' }
function Says { $o = node ci/page.js @args; $script:said = $o; Write-Host "   $o"; $LASTEXITCODE -eq 0 }
function Card($on) { if ($on) { subst X: C:\card } else { subst X: /D } }
$mp = Get-ChildItem "$env:ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe" -ErrorAction SilentlyContinue | Sort-Object FullName | Select-Object -Last 1 -ExpandProperty FullName; if (-not $mp) { $mp = "$env:ProgramFiles\Windows Defender\MpCmdRun.exe" }
$new = (Get-Item dist\CapturePace-Setup-*.exe).FullName; & $mp -Scan -ScanType 3 -File $new -DisableRemediation | Select-Object -Last 1; Ok 'Defender finds nothing' ($LASTEXITCODE -eq 0)
& (Get-Item C:\Windows\Microsoft.NET\Framework64\v4*\csc.exe).FullName /nologo /out:fake.exe ci\Fake.cs
New-Item -ItemType Directory -Force C:\card\DCIM\100NCZ_8 | Out-Null
Add-Type -AssemblyName System.Drawing; 1..250 | ForEach-Object { $b = New-Object Drawing.Bitmap 64, 48; $b.Save("C:\card\DCIM\100NCZ_8\DSC_$($_.ToString('0000')).JPG", [Drawing.Imaging.ImageFormat]::Jpeg); $b.Dispose() }
curl.exe -sSfL -o old.exe https://github.com/sBranha/Software-Updates/releases/download/capturepace-v0.7.0/CapturePace-Setup-0.7.0.exe
# His copy lives in a folder with a space in its name: put it somewhere plain, then move it there.
$p = Start-Process (Get-Item old.exe).FullName '/S /allusers /D=C:\CPtmp' -PassThru; [void]$p.WaitForExit(120000); Start-Sleep 4; Get-Process CapturePace -ErrorAction SilentlyContinue | Stop-Process -Force
New-Item -ItemType Directory -Force (Split-Path $dir) | Out-Null; $from = (Get-ChildItem C:\CPtmp -Recurse -Filter CapturePace.exe | Select-Object -First 1).DirectoryName; $from; Move-Item $from $dir
foreach ($k in 'HKLM:\Software\408e7025-2322-56ce-8750-7f3c75a07048', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\408e7025-2322-56ce-8750-7f3c75a07048') { $r = Get-Item $k; foreach ($n in $r.GetValueNames()) { $v = $r.GetValue($n); if ("$v".Contains($from)) { Set-ItemProperty $k $n ("$v".Replace($from, $dir)) }; "  $n = $((Get-Item $k).GetValue($n))" } }
Ok 'the last version installs where his is' ((Test-Path $exe) -and (Ver) -eq '0.7.0')
if ($bad) { exit 1 }
Run; Ok 'and opens' (Says 'v0.7.0'); Shut
'{"a":1}' | Out-File "$data\keepme.txt"
# Does the old one really stall on a reader like his?
Swap; $stuck = 0
foreach ($i in 1..4) { Run; [void](Says 'v0.7.0'); Start-Sleep 4; Card $true; Start-Sleep 9; if (Says 'v0.7.0') { if ($said -match 'Reading NIKON Z 8.*100 files') { $stuck++ } }; Shut; Card $false }
"old version stuck $stuck of 4 times"
# The update goes over it while it runs, the way the app does it
Run; [void](Says 'v0.7.0'); $p = Start-Process $new '/S --updated --force-run' -PassThru; [void]$p.WaitForExit(240000); Start-Sleep 6
Ok 'the new one goes over it in the same place' ((Ver) -eq $env:V -and (Get-Item $exe).VersionInfo.ProductVersion -like "$env:V*")
Ok 'only one copy is installed' (-not (Test-Path "$env:LOCALAPPDATA\Programs\CapturePace\CapturePace.exe"))
Ok 'it opens again by itself' ([bool](Get-Process CapturePace -ErrorAction SilentlyContinue)); Ok 'settings are kept' (Test-Path "$data\keepme.txt"); Shut
Ok 'the real camera helper is in it' ((Get-FileHash "$dir\resources\helper\CameraHelper.exe").Hash -eq (Get-FileHash helper\out\CameraHelper.exe).Hash)
Run; Ok 'opens with the real helper' (Says "v$env:V" 'Plug in your camera'); Shut
Swap
foreach ($i in 1..4) { Run; [void](Says "v$env:V"); Start-Sleep 4; Card $true; Ok "card put in, try $i" (Says 'Memory card (X:) connected' '250 new photos'); Start-Sleep 4; Ok '  and it stays there' (Says 'Memory card (X:) connected' '250 new photos'); Shut; Card $false }
Card $true; Run; Ok 'card already in when it opens' (Says 'Memory card (X:) connected' '250 new photos'); Shut; Card $false
$led = @{}; $n = 0; Get-ChildItem C:\card\DCIM -Recurse -File | ForEach-Object { $n++; $st = [math]::Floor(([DateTimeOffset]$_.LastWriteTimeUtc).ToUnixTimeMilliseconds() / 60000); if ($n -le 12) { $st-- }; if ($n -le 249) { $led["$($_.Name.ToLower())|$($_.Length)|$st"] = $_.FullName } }
[IO.File]::WriteAllText("$data\imported.json", ($led | ConvertTo-Json -Compress)); Card $true; Run; Ok 'photos remembered a hair off are not new again' (Says '1 new photos' '249 already imported'); Shut; Card $false
Remove-Item "$data\imported.json"; # A camera on the cable that leaves a picture off its list, one that never gives it, and one that goes quiet
function Cam($mode, $want) { $mode | Out-File C:\card\realcam.txt -Encoding ascii; Remove-Item C:\n.txt -ErrorAction SilentlyContinue; Run; [void](Says "v$env:V"); Start-Sleep 3; Card $true; Ok "camera on the cable: $mode" (Says @want); "   readings: $(Get-Content C:\n.txt)" }
$env:CAPTUREPACE_QUIET_MS = '4000'
foreach ($m in 'fine', 'miss', 'quiet') { Cam $m @('NIKON Z 8 connected', '250 new photos'); Ok '  no warning' ($said -notmatch 'erase'); Shut; Card $false; Remove-Item C:\card\realcam.txt }
Cam 'gone' @('249 new photos', "Picture DSC_0100 is not on the camera's list"); Shut; Card $false; Remove-Item C:\card\realcam.txt
# Bring them all in from the card
Remove-Item "$data\imported.json" -ErrorAction SilentlyContinue; Card $true; Run; [void](Says '250 new photos')
$env:RUN = "document.querySelector('[data-act=pick-cat]').click();setTimeout(()=>document.querySelector('[data-act=start-import]').click(),800)"; $in = Says '250 on the card, 250 copied' 'Every picture is on this computer'; $env:RUN = ''; Start-Sleep 2
$got = @(Get-ChildItem "$env:USERPROFILE\Pictures" -Recurse -Filter DSC_*.JPG).Count; Ok "all 250 copied ($got)" ($in -and $got -eq 250); Shut; Card $false
Start-Process "$dir\Uninstall CapturePace.exe" '/S /allusers' -Wait; Start-Sleep 8; Ok 'comes off clean' (-not (Test-Path $exe)); exit $bad
