# Opens real windows, saves where they are, scrambles them, and checks they go back.
param([string]$Exe)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, System.Web.Extensions
[void][Reflection.Assembly]::LoadFrom((Resolve-Path $Exe)); $C = [WindowSpots.Core]
$C::Folder = Join-Path $env:TEMP ('spots' + (Get-Random))
$win = @'
param($title) Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = $title; [Windows.Forms.Application]::Run($f)
'@
$ps1 = Join-Path $env:TEMP 'win.ps1'; Set-Content $ps1 $win
$procs = 'Check-In Station', 'Camera Test', 'Pickup Caller Test' | % { Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', $ps1, "`"$_`"" -PassThru }
Add-Type 'using System;using System.Runtime.InteropServices;public class U{[DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int t,uint f);[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern bool SetWindowText(IntPtr h,string t);}'
function Mine { @($C::Open() | ? { $_.Now.Name -match 'Station|Camera Test|Pickup Caller Test' } | sort { $_.Now.Name }) }
function Say($t, $ok) { if (-not $ok) { throw "FAILED: $t" }; "ok  $t" }
try {
  $n = 0; while ((Mine).Count -lt 3 -and $n++ -lt 60) { sleep -Milliseconds 500 }
  $w = Mine; Say 'finds the three windows' ($w.Count -eq 3)
  "screen: $([Windows.Forms.Screen]::PrimaryScreen.WorkingArea)"
  $at = (300,20,420,300), (20,20,260,500), (300,340,420,260)
  0..2 | % { [void][U]::SetWindowPos($w[$_].Handle, 0, $at[$_][0], $at[$_][1], $at[$_][2], $at[$_][3], 0x40) }; sleep 1
  $l = New-Object 'Collections.Generic.List[WindowSpots.Spot]'; Mine | % { $l.Add($_.Now) }; $C::Save($l)
  $saved = $C::Load(); Say 'saves and loads' ($saved.Count -eq 3 -and $saved[1].H -eq 500)
  # one moved, one minimized, one maximized with a changed title
  [void][U]::SetWindowPos($w[0].Handle, 0, 5, 5, 700, 500, 0x40); [void][U]::ShowWindow($w[1].Handle, 6); [void][U]::ShowWindow($w[2].Handle, 3); [void][U]::SetWindowText($w[1].Handle, 'Check-In Station - 12 checked in'); sleep 1
  $r = $C::PutBack($saved); sleep 1; Say 'moves all three' ($r.Moved.Count -eq 3 -and $r.Missing.Count -eq 0)
  $now = Mine; 0..2 | % { $s = $saved[$_]; $x = $now[$_].Now; Say "$($s.Name): $($x.X),$($x.Y) $($x.W)x$($x.H)" ($x.X -eq $s.X -and $x.Y -eq $s.Y -and $x.W -eq $s.W -and $x.H -eq $s.H -and -not $x.Max) }
  $far = $C::OnScreen((New-Object Drawing.Rectangle 9000, 9000, 400, 300)); Say 'an unplugged screen comes back to the main one' ([Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Contains($far))
  $f = New-Object WindowSpots.MainForm; $f.Show(); [Windows.Forms.Application]::DoEvents()
  function Shot($p) { [Windows.Forms.Application]::DoEvents(); $b = New-Object Drawing.Bitmap $f.Width, $f.Height; $f.DrawToBitmap($b, (New-Object Drawing.Rectangle 0, 0, $f.Width, $f.Height)); $b.Save((Join-Path $PWD $p)) }
  Shot 'shot-home.png'; $f.Choose(); Shot 'shot-pick.png'; $f.Close()
  $procs[1] | Stop-Process; sleep 2
  $r = $C::PutBack($saved); Say 'says which one is not open' ($r.Missing.Count -eq 1 -and $r.Moved.Count -eq 2)
  $f = New-Object WindowSpots.MainForm; $f.Show(); $f.GetType().GetMethod('PutBack', [Reflection.BindingFlags]'NonPublic,Instance').Invoke($f, @()); Shot 'shot-missing.png'; $f.Close()
} finally { $procs | Stop-Process -ErrorAction SilentlyContinue }
$p = Start-Process (Resolve-Path $Exe) -PassThru; sleep 4; Say 'the program opens and stays open' (-not $p.HasExited -and $p.MainWindowTitle -eq 'Window Spots'); $p | Stop-Process
