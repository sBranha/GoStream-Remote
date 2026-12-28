# Opens real windows, saves where they are, scrambles them, and checks they go back.
param([string]$Exe, [string]$Setup)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, System.Web.Extensions
[void][Reflection.Assembly]::LoadFrom((Resolve-Path $Exe)); $C = [OneClick.Core]
$C::Folder = Join-Path $env:TEMP ('spots' + (Get-Random))
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"; $dir = Join-Path $env:TEMP ('apps' + (Get-Random)); $names = 'Camera Test', 'Check-Ins Test', 'Pickup Test', 'Tunes Extra'
# Check-Ins gets a version folder, like programs that update themselves
$exes = $names | % { $d = Join-Path $dir $(if ($_ -like 'Check*') { 'checkins\app-1.0.0' } else { $_ }); [void](mkdir $d); $e = Join-Path $d "$_.exe"; & $csc /nologo /target:winexe "/out:$e" /r:System.Windows.Forms.dll /r:System.Drawing.dll TestApp.cs; $e }
Add-Type 'using System;using System.Runtime.InteropServices;public class U{[DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int t,uint f);[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern bool SetWindowText(IntPtr h,string t);}'
function Mine { @($C::Open() | ? { $_.Now.Program -like '* Test' } | sort { $_.Now.Program }) }
function Stop-Apps { Get-Process | ? { $_.ProcessName -like '* Test' } | Stop-Process -Force; sleep 1 }
function Run { $q = New-Object 'Collections.Generic.List[OneClick.Spot]'; $saved | % { $q.Add($_) }; $r = [OneClick.Runner]::new($q, (New-Object 'Collections.Generic.List[OneClick.Spot]')); $r.Patience = 25; $t = Get-Date; while (-not $r.Step()) { sleep -Milliseconds 300 }; "    took $([int]((Get-Date) - $t).TotalSeconds) s" | Out-Host; $r.Result }
function Check($what) { $now = Mine; 0..2 | % { $s = $saved[$_]; $x = $now[$_].Now; Say "$what, $($s.Program): $($x.X),$($x.Y) $($x.W)x$($x.H)" ($x.X -eq $s.X -and $x.Y -eq $s.Y -and $x.W -eq $s.W -and $x.H -eq $s.H -and -not $x.Max) } }
function Say($t, $ok) { if (-not $ok) { throw "FAILED: $t" }; "ok  $t" }
try {
  $exes[0..2] | % { Start-Process $_ }; sleep 7; $w = Mine; Say 'finds the three windows' ($w.Count -eq 3)
  "screen: $([Windows.Forms.Screen]::PrimaryScreen.WorkingArea)"
  $at = (505,350,480,350), (0,0,500,700), (505,0,480,345)
  0..2 | % { [void][U]::SetWindowPos($w[$_].Handle, 0, $at[$_][0], $at[$_][1], $at[$_][2], $at[$_][3], 0x40) }; sleep 1
  $l = New-Object 'Collections.Generic.List[OneClick.Spot]'; Mine | % { $l.Add($_.Now) }; $C::Save($l)
  $saved = $C::Load(); Say 'saves and loads' ($saved.Count -eq 3 -and $saved[1].H -eq 700)
  Stop-Apps; Say 'all closed' ((Mine).Count -eq 0)
  $r = Run; Say 'opens all three' ($r.Moved.Count -eq 3); sleep 2; Check 'opened'; Say 'opens each one once' ((Mine).Count -eq 3)
  $w = Mine; [void][U]::SetWindowPos($w[0].Handle, 0, 5, 5, 700, 500, 0x40); [void][U]::ShowWindow($w[1].Handle, 6); [void][U]::ShowWindow($w[2].Handle, 3); sleep 1
  $r = Run; Check 'already open, moved around'; Say 'opens nothing twice' ((Mine).Count -eq 3)
  Stop-Apps; Rename-Item (Join-Path $dir 'checkins\app-1.0.0') 'app-1.1.0'; $r = Run; Say 'still opens after a program updates itself' ($r.Moved.Count -eq 3)
  $q = New-Object 'Collections.Generic.List[OneClick.Spot]'; $saved | % { $q.Add($_) }; $K = [OneClick.Keeper]::new($q); $K.Step(); $w = Mine
  [void][U]::SetWindowPos($w[0].Handle, 0, 5, 5, 700, 500, 0x40); [void][U]::ShowWindow($w[1].Handle, 6); [void][U]::ShowWindow($w[2].Handle, 3); sleep 1; $K.Step(); sleep 1; Check 'locked, after being moved'
  $f = New-Object OneClick.MainForm; $f.Show()
  function global:Shot($p) { [Windows.Forms.Application]::DoEvents(); $b = New-Object Drawing.Bitmap $f.Width, $f.Height; $f.DrawToBitmap($b, (New-Object Drawing.Rectangle 0, 0, $f.Width, $f.Height)); $b.Save((Join-Path $PWD $p)) }
  Shot 'shot-home.png'; $f.Choose(); Shot 'shot-pick.png'; $f.Go(); $f.GetType().GetField('run', [Reflection.BindingFlags]'NonPublic,Instance').SetValue($f, $null); $f.GetType().GetMethod('Lock', [Reflection.BindingFlags]'NonPublic,Instance').Invoke($f, @()); $f.GetType().GetMethod('AskLock', [Reflection.BindingFlags]'NonPublic,Instance').Invoke($f, @()); Shot 'shot-ask.png'; $f.GetType().GetMethod('Front', [Reflection.BindingFlags]'NonPublic,Instance').Invoke($f, @()); $f.GetType().GetMethod('Answer', [Reflection.BindingFlags]'NonPublic,Instance').Invoke($f, @($true)); Shot 'shot-locked.png'; $f.Dispose()
  Stop-Apps; Remove-Item $exes[0]; $r = Run; Say 'says which one would not open' ($r.Missing.Count -eq 1 -and $r.Moved.Count -eq 2)
  $far = $C::OnScreen((New-Object Drawing.Rectangle 9000, 9000, 400, 300)); Say 'an unplugged screen comes back to the main one' ([Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Contains($far))
  # Windows' own Settings is the same kind of app as Camera
  Start-Process 'ms-settings:about'; $n = 0; do { sleep 1; $sw = @($C::Open() | ? { $_.Now.AppId -like '*immersivecontrolpanel*' }) } while (-not $sw -and $n++ -lt 25)
  if ($sw) {
    [void][U]::SetWindowPos($sw[0].Handle, 0, 100, 80, 700, 560, 0x40); sleep 2; $one = @($C::Open() | ? { $_.Now.AppId -like '*immersivecontrolpanel*' })[0].Now; "    $($one.Program) $($one.AppId)"
    $saved = New-Object 'Collections.Generic.List[OneClick.Spot]'; $saved.Add($one); Stop-Process -Name SystemSettings -Force; sleep 3
    Say 'Settings is closed' (-not ($C::Open() | ? { $_.Now.AppId -like '*immersivecontrolpanel*' })); $r = Run; $x = @($C::Open() | ? { $_.Now.AppId -like '*immersivecontrolpanel*' })[0].Now
    Say "opens a Windows app like Camera: $($x.X),$($x.Y) $($x.W)x$($x.H)" ($r.Moved.Count -eq 1 -and $x.X -eq $one.X -and $x.Y -eq $one.Y -and $x.W -eq $one.W -and $x.H -eq $one.H)
  } else { 'SKIPPED: no Windows app to try on this machine' }
} finally { Stop-Apps }
$p = Start-Process (Resolve-Path $Exe) -PassThru; sleep 4; $p.Refresh(); Say 'the program opens and stays open' (-not $p.HasExited -and $p.MainWindowTitle -eq 'One Click'); $p | Stop-Process
# The whole thing the way it's used: press the real save button, close everything, double-click the icon
$C::Folder = Join-Path $env:LOCALAPPDATA 'One Click'
$exes[1], $exes[2] | % { $q = $_ -replace 'app-1.0.0', 'app-1.1.0'; Start-Process $q }; sleep 6
Mine | % { [void][U]::SetWindowPos($_.Handle, 0, 40, 30, 450, 380, 0x40) }; sleep 1
$f = New-Object OneClick.MainForm; $f.Show(); $f.Choose(); $in = [Reflection.BindingFlags]'NonPublic,Instance'
$box = $f.GetType().GetField('list', $in).GetValue($f); 0..($box.Items.Count - 1) | % { $box.SetItemChecked($_, ($box.Items[$_] -like '*Test')) }
$f.GetType().GetMethod('Keep', $in).Invoke($f, @()); Say 'it asks before it locks' ($C::Locks -eq $null); $f.GetType().GetMethod('Answer', $in).Invoke($f, @($true)); $f.Dispose(); Say 'the save button saves the ticked ones' ($C::Load().Count -eq 2)
Start-Process (Resolve-Path $Setup) '/VERYSILENT /SUPPRESSMSGBOXES' -Wait; $lnk = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'One Click.lnk'; $k = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
Say 'the installer puts the icon on the desktop' ((Test-Path $lnk) -and $k.Arguments -eq '--go' -and $k.TargetPath -like '*One Click.exe')
Stop-Apps
Invoke-Item $lnk; $seen = $false; 1..35 | % { sleep -Milliseconds 400; if ($C::Open() | ? { $_.Now.Name -eq 'One Click' }) { $seen = $true } }; Say 'its own window never pops up' (-not $seen); $p = @(Get-Process 'One Click'); Say 'the icon starts it, and its window is out of the way' ($p.Count -eq 1 -and $p[0].MainWindowHandle -eq 0)
function InPlace { $m = Mine; $m.Count -eq 2 -and -not ($m | ? { $_.Now.X -ne 40 -or $_.Now.Y -ne 30 -or $_.Now.W -ne 450 -or $_.Now.H -ne 380 }) }
Say 'the windows are up, in place' (InPlace)
$m = Mine; [void][U]::SetWindowPos($m[0].Handle, 0, 300, 200, 600, 300, 0x40); [void][U]::ShowWindow($m[1].Handle, 6); sleep 2; Say 'moved and minimized ones go back by themselves' (InPlace)
$m[0].Now.Path; Get-Process $m[0].Now.Program | Stop-Process; sleep 3; Say 'closing one is allowed' ((Mine).Count -eq 1); Invoke-Item $lnk; sleep 14; Say 'the icon again brings it back, still one copy running' ((InPlace) -and @(Get-Process 'One Click').Count -eq 1)
Start-Process $k.TargetPath; sleep 3; $p = Get-Process 'One Click'; Say 'opening it from the Start menu shows its window' ($p.MainWindowTitle -eq 'One Click')
Start-Process (Resolve-Path $Setup) '/VERYSILENT /SUPPRESSMSGBOXES' -Wait; Say 'installing over it while it runs works' (-not (Get-Process 'One Click' -ErrorAction SilentlyContinue)); Invoke-Item $lnk; sleep 10
$n = Start-Process regedit -PassThru -ErrorAction SilentlyContinue; sleep 4
$other = @($C::Open() | ? { $_.Now.Program -eq 'regedit' }); if ($other) { [void][U]::SetWindowPos($other[0].Handle, 0, 220, 160, 500, 330, 0x40); sleep 2; $o = @($C::Open() | ? { $_.Now.Program -eq 'regedit' })[0].Now; Say 'another program still moves freely' ($o.X -eq 220 -and $o.Y -eq 160); Say 'and stays in front of the locked ones' ($C::Open()[0].Now.Program -eq 'regedit'); Stop-Process -Name regedit -Force } else { 'SKIPPED: regedit did not open' }
Start-Process $k.TargetPath '--quit' -Wait; Stop-Apps; sleep 1
# A music player: opened too, but no spot and no lock
$C::Locks = $true; Start-Process $exes[3]; sleep 6; $f = New-Object OneClick.MainForm; $f.Show(); $f.ChooseExtras(); $box = $f.GetType().GetField('list', $in).GetValue($f)
0..($box.Items.Count - 1) | % { $box.SetItemChecked($_, ($box.Items[$_] -like '*Tunes Extra')) }; Shot 'shot-extras.png'; $f.GetType().GetMethod('Keep', $in).Invoke($f, @()); Shot 'shot-extras-saved.png'; $f.Dispose()
Say 'remembers the music player' ($C::LoadExtras().Count -eq 1 -and $C::Load().Count -eq 2); Stop-Process -Name 'Tunes Extra'; sleep 1
function Tunes { @($C::Open() | ? { $_.Now.Program -eq 'Tunes Extra' }) }
Invoke-Item $lnk; sleep 16; Say 'the icon opens the music player too' ((Tunes).Count -eq 1 -and (InPlace))
$o = @($C::Open() | % { $_.Now.Program }); "    front to back: $($o -join ', ')"; Say 'the music starts out behind the others' ($o.IndexOf('Tunes Extra') -gt $o.IndexOf('Check-Ins Test') -and $o.IndexOf('Tunes Extra') -gt $o.IndexOf('Pickup Test'))
[void][U]::SetWindowPos((Tunes)[0].Handle, 0, 210, 170, 420, 310, 0x40); sleep 2; $x = (Tunes)[0].Now; Say 'the music can be brought up and moved' ($x.X -eq 210 -and $x.Y -eq 170 -and $C::Open()[0].Now.Program -eq 'Tunes Extra')
Invoke-Item $lnk; sleep 12; $x = (Tunes)[0].Now; Say 'clicking again leaves the music where it is, one copy' ((Tunes).Count -eq 1 -and $x.X -eq 210)
Get-Process 'One Click' | Stop-Process -Force; Get-Process 'Tunes Extra' | Stop-Process -Force; $f = New-Object OneClick.MainForm; $f.ChooseExtras(); $box = $f.GetType().GetField('list', $in).GetValue($f); Say 'a closed one stays on the list, ticked' (@($box.CheckedItems) -like '*Tunes Extra'); $f.Dispose()
Remove-Item (Join-Path $C::Folder 'extras.json'); Stop-Apps
# If one can't be opened, it does speak up
$hid = $exes[1] -replace 'app-1.0.0', 'app-1.1.0'; Rename-Item $hid 'x.tmp'; $rp = Start-Process $k.TargetPath '--go' -PassThru; $n = 0; while (-not ($C::Open() | ? { $_.Now.Name -eq 'One Click' }) -and $n++ -lt 75) { sleep 1 }; Say 'it shows its window if something would not open' ($n -lt 75); Start-Process $k.TargetPath '--quit' -Wait; Rename-Item (Join-Path (Split-Path $hid) 'x.tmp') (Split-Path $hid -Leaf); Stop-Apps
# Answered No: it opens everything and goes away
$C::Locks = $false; Invoke-Item $lnk; sleep 16; Say 'without the lock, it opens them and closes itself' ((InPlace) -and -not (Get-Process 'One Click' -ErrorAction SilentlyContinue)); Stop-Apps
# Coming from 1.2: running, from the settings folder, with a layout saved
$was = Join-Path $C::Folder 'One Click.exe'; Copy-Item $Exe $was; $p = Start-Process $was -PassThru; sleep 3; $sl = Join-Path ([Environment]::GetFolderPath('Programs')) 'One Click.lnk'; Set-Content $sl 'x'
Start-Process (Resolve-Path $Setup) '/VERYSILENT /SUPPRESSMSGBOXES' -Wait; Say 'it replaces 1.2 while that is running' ($p.HasExited -and -not (Test-Path $was) -and -not (Test-Path $sl) -and $C::Load().Count -eq 2)
$p = Start-Process $k.TargetPath -PassThru; sleep 3; Say 'and the new one is what opens' (-not $p.HasExited -and $p.Path -like '*Programs\One Click\*'); Start-Process $k.TargetPath '--quit' -Wait
# Coming from the first version, Window Spots
$oldDir = Join-Path $env:LOCALAPPDATA 'Window Spots'; [void](mkdir $oldDir -Force); Move-Item (Join-Path $C::Folder 'layout.json') $oldDir -Force; Remove-Item (Join-Path $C::Folder 'lock.txt'); Copy-Item $Exe (Join-Path $oldDir 'Window Spots.exe')
$oldLnk = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Open Everything.lnk'; Set-Content $oldLnk 'x'
Start-Process (Resolve-Path $Setup) '/VERYSILENT /SUPPRESSMSGBOXES' -Wait; $p = Start-Process $k.TargetPath -PassThru; sleep 4; Say 'it brings over the layout from Window Spots' ($C::Load().Count -eq 2 -and (Test-Path $lnk) -and -not (Test-Path $oldLnk) -and -not (Test-Path (Join-Path $oldDir 'Window Spots.exe'))); Start-Process $k.TargetPath '--quit' -Wait; Say 'it closes when told to' $p.HasExited
Start-Process (Get-ChildItem (Split-Path $k.TargetPath) unins*.exe).FullName '/VERYSILENT /SUPPRESSMSGBOXES' -Wait; sleep 3; Say 'it uninstalls cleanly' (-not (Test-Path $lnk) -and -not (Test-Path $k.TargetPath))
