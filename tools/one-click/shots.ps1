# Pictures of the real program for the website, with sample program names.
param([string]$Exe)
$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Windows.Forms, System.Drawing, System.Web.Extensions
[void][Reflection.Assembly]::LoadFrom((Resolve-Path $Exe)); $C = [OneClick.Core]; $C::Folder = Join-Path $env:TEMP ('pics' + (Get-Random)); $in = [Reflection.BindingFlags]'NonPublic,Instance'
function Spot($n) { $s = New-Object OneClick.Spot; $s.Name = $n; $s.Program = $n; $s.Path = 'C:\Windows\notepad.exe'; $s }
function List($a) { $l = New-Object 'Collections.Generic.List[OneClick.Spot]'; $a | % { $l.Add((Spot $_)) }; , $l }
$f = New-Object OneClick.MainForm; $f.Icon = New-Object Drawing.Icon (Resolve-Path icon.ico); $f.Show()
function Box { $f.GetType().GetField('list', $in).GetValue($f) }
function Call($m, $a = @()) { [void]$f.GetType().GetMethod($m, $in).Invoke($f, $a) }
# just the inside of the window, so it looks the same on any Windows
function Pic($p) { [Windows.Forms.Application]::DoEvents(); $b = New-Object Drawing.Bitmap $f.Width, $f.Height; $f.DrawToBitmap($b, (New-Object Drawing.Rectangle 0, 0, $f.Width, $f.Height)); $o = $f.PointToScreen((New-Object Drawing.Point 0, 0)); $r = New-Object Drawing.Rectangle ($o.X - $f.Left), ($o.Y - $f.Top), $f.ClientSize.Width, $f.ClientSize.Height; $b.Clone($r, $b.PixelFormat).Save((Join-Path $PWD $p)) }
function Items($a, $ticked) { $b = Box; $b.Items.Clear(); $b.HorizontalScrollbar = $false; $a | % { [void]$b.Items.Add($_, ($ticked -contains $_)) }; $b.ClearSelected() }
$f.Choose(); Items @('Check-Ins', 'Pickup Caller', 'Camera', 'Google Chrome') @('Check-Ins', 'Pickup Caller', 'Camera'); $f.GetType().GetField('pick', $in).GetValue($f).Enabled = $true; Call 'Only' (, [Windows.Forms.Control[]]@('head', 'list', 'pick', 'cancel' | % { $f.GetType().GetField($_, $in).GetValue($f) })); $f.GetType().GetField('head', $in).GetValue($f).Text = "Tick the ones to remember, just as they are now."; Pic 'shot-web-pick.png'
$C::Save((List @('Check-Ins', 'Pickup Caller', 'Camera'))); Call 'AskLock'; Pic 'shot-web-lock.png'
$C::Locks = $true; $f.GetType().GetField('keep', $in).SetValue($f, [OneClick.Keeper]::new((List @('x')))); Call 'Home' (, 'Saved and locked in place. From now on, double-click One Click on the desktop.'); Pic 'shot-web-home.png'
$f.ChooseExtras(); Items @('Apple Music', 'Google Chrome') @('Apple Music'); Pic 'shot-web-extras.png'; $f.Dispose()
