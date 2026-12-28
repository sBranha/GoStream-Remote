[Setup]
AppId=TechBoothApps.OneClick
AppName=One Click
AppVersion=1.3.1
AppPublisher=Tech Booth Apps
AppPublisherURL=https://techboothapps.com
DefaultDirName={localappdata}\Programs\One Click
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
OutputDir=.
OutputBaseFilename=One-Click-Setup-1.3.1
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\One Click.exe
WizardStyle=modern
[Files]
Source: "One-Click.exe"; DestDir: "{app}"; DestName: "One Click.exe"; Flags: ignoreversion
[InstallDelete]
; from the first version, which was called Window Spots
Type: files; Name: "{userdesktop}\Open Everything.lnk"
Type: files; Name: "{userprograms}\Window Spots.lnk"
Type: files; Name: "{localappdata}\Window Spots\Window Spots.exe"
[Icons]
Name: "{userdesktop}\One Click"; Filename: "{app}\One Click.exe"; Parameters: "--go"
Name: "{userprograms}\One Click settings"; Filename: "{app}\One Click.exe"
[Run]
Filename: "{app}\One Click.exe"; Description: "Open One Click"; Flags: nowait postinstall skipifsilent
[UninstallRun]
Filename: "{app}\One Click.exe"; Parameters: "--quit"; RunOnceId: "quit"
[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var R: Integer;
begin
  if FileExists(ExpandConstant('{app}\One Click.exe')) then Exec(ExpandConstant('{app}\One Click.exe'), '--quit', '', SW_HIDE, ewWaitUntilTerminated, R);
  Result := '';
end;
