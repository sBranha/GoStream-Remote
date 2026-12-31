; X32 Ears installer, for this Windows user only (no admin needed). makensis -DVER=x.y.z -DAPP=<folder> -DOUT=<file> installer.nsi
Unicode true
SetCompressor /SOLID lzma
!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
Name "X32 Ears"
OutFile "${OUT}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\X32 Ears"
InstallDirRegKey HKCU "Software\X32 Ears" ""
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\X32 Ears"
!define MUI_ICON "${ICO}"
!define MUI_UNICON "${ICO}"
VIProductVersion "${VER}.0"
VIAddVersionKey "ProductName" "X32 Ears"
VIAddVersionKey "FileDescription" "X32 Ears Setup"
VIAddVersionKey "FileVersion" "${VER}"
VIAddVersionKey "LegalCopyright" "sBranha"
!define MUI_FINISHPAGE_RUN "$INSTDIR\X32 Ears.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!macro CLOSE
  DetailPrint "Closing X32 Ears..."
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "X32 Ears.exe"'
  Pop $0
  Sleep 800
!macroend
Section
  !insertmacro CLOSE
  StrCpy $1 0
  ${Do}
    ClearErrors
    ${IfNot} ${FileExists} "$INSTDIR\X32 Ears.exe"
      ${ExitDo}
    ${EndIf}
    Delete "$INSTDIR\X32 Ears.exe"
    ${IfNot} ${Errors}
      ${ExitDo}
    ${EndIf}
    IntOp $1 $1 + 1
    ${If} $1 > 10
      MessageBox MB_RETRYCANCEL "X32 Ears is still open. Close it, then click Retry." /SD IDCANCEL IDRETRY +2
      Abort
    ${EndIf}
    Sleep 700
  ${Loop}
  SetOutPath "$INSTDIR"
  File /r "${APP}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall X32 Ears.exe"
  CreateShortcut "$SMPROGRAMS\X32 Ears.lnk" "$INSTDIR\X32 Ears.exe"
  CreateShortcut "$DESKTOP\X32 Ears.lnk" "$INSTDIR\X32 Ears.exe"
  WriteRegStr HKCU "Software\X32 Ears" "" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "X32 Ears"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${KEY}" "Publisher" "sBranha"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\X32 Ears.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall X32 Ears.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "--force-run" $R1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\X32 Ears.exe"'
  ${EndIf}
SectionEnd
Section "Uninstall"
  !insertmacro CLOSE
  Delete "$DESKTOP\X32 Ears.lnk"
  Delete "$SMPROGRAMS\X32 Ears.lnk"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\LICENSE*"
  Delete "$INSTDIR\X32 Ears.exe"
  Delete "$INSTDIR\Uninstall X32 Ears.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\X32 Ears"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.X32 Ears"
SectionEnd
