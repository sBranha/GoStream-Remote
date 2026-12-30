[Setup]
AppId=TechBoothApps.ServiceCheck
AppName=Service Check
AppVersion=1.2.0
AppPublisher=Steven Branham
AppCopyright=Built by Steven Branham
AppPublisherURL=https://techboothapps.com
DefaultDirName={localappdata}\Programs\Service Check
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
OutputDir=.
OutputBaseFilename=Service-Check-Setup-1.2.0
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\Service Check.exe
WizardStyle=modern
CloseApplications=yes
[Files]
Source: "Service-Check.exe"; DestDir: "{app}"; DestName: "Service Check.exe"; Flags: ignoreversion
[Icons]
Name: "{userdesktop}\Service Check"; Filename: "{app}\Service Check.exe"
Name: "{userprograms}\Service Check"; Filename: "{app}\Service Check.exe"
[Run]
Filename: "{app}\Service Check.exe"; Description: "Open Service Check"; Flags: nowait postinstall skipifsilent
Filename: "{app}\Service Check.exe"; Flags: nowait; Check: Again
[Code]
function Again: Boolean; begin Result := ExpandConstant('{param:RELAUNCH|0}') = '1'; end;   // "Put it on now" opens it again
