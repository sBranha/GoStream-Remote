[Setup]
AppId=TechBoothApps.SlideRemote
AppName=Slide Remote
AppVersion={#V}
AppPublisher=Steven Branham
AppCopyright=Built by Steven Branham
AppPublisherURL=https://techboothapps.com
DefaultDirName={localappdata}\Programs\Slide Remote
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
OutputDir=.
OutputBaseFilename=Slide-Remote-Setup-{#V}
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\Slide Remote.exe
WizardStyle=modern
Compression=lzma2/ultra64
SolidCompression=yes
[Files]
Source: "Slide-Remote.exe"; DestDir: "{app}"; DestName: "Slide Remote.exe"; Flags: ignoreversion
[Icons]
Name: "{userdesktop}\Slide Remote"; Filename: "{app}\Slide Remote.exe"
Name: "{userprograms}\Slide Remote"; Filename: "{app}\Slide Remote.exe"
[Run]
Filename: "{app}\Slide Remote.exe"; Description: "Open Slide Remote"; Flags: nowait postinstall skipifsilent
Filename: "{app}\Slide Remote.exe"; Parameters: "--serve"; Flags: nowait; Check: Again
[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueName: "Slide Remote"; Flags: uninsdeletevalue dontcreatekey
[Code]
// it keeps running for the iPads after its window is closed, so stop it before the file is replaced or taken off
function Again: Boolean; begin Result := ExpandConstant('{param:RELAUNCH|0}') = '1'; end;   // it's updating itself, so the iPads get it back
procedure StopIt; var r: Integer; begin Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM "Slide Remote.exe"', '', SW_HIDE, ewWaitUntilTerminated, r); end;
function PrepareToInstall(var NeedsRestart: Boolean): String; begin StopIt; Result := ''; end;
procedure CurUninstallStepChanged(s: TUninstallStep); begin if s = usUninstall then StopIt; end;
