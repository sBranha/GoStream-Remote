; Mix Tag installer, for this Windows user only (no admin needed). makensis -DVER=x.y.z -DAPP=<folder> -DOUT=<file> installer.nsi
Unicode true
SetCompressor /SOLID lzma
!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
Name "Mix Tag"
OutFile "${OUT}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Mix Tag"
InstallDirRegKey HKCU "Software\Mix Tag" ""
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Mix Tag"
!define MUI_ICON "${ICO}"
!define MUI_UNICON "${ICO}"
VIProductVersion "${VER}.0"
VIAddVersionKey "ProductName" "Mix Tag"
VIAddVersionKey "FileDescription" "Mix Tag Setup"
VIAddVersionKey "FileVersion" "${VER}"
VIAddVersionKey "LegalCopyright" "sBranha"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Mix Tag.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!macro CLOSE
  DetailPrint "Closing Mix Tag..."
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "Mix Tag.exe"'
  Pop $0
  Sleep 800
!macroend
Section
  !insertmacro CLOSE
  StrCpy $1 0
  ${Do}
    ClearErrors
    ${IfNot} ${FileExists} "$INSTDIR\Mix Tag.exe"
      ${ExitDo}
    ${EndIf}
    Delete "$INSTDIR\Mix Tag.exe"
    ${IfNot} ${Errors}
      ${ExitDo}
    ${EndIf}
    IntOp $1 $1 + 1
    ${If} $1 > 10
      MessageBox MB_RETRYCANCEL "Mix Tag is still open. Close it, then click Retry." /SD IDCANCEL IDRETRY +2
      Abort
    ${EndIf}
    Sleep 700
  ${Loop}
  SetOutPath "$INSTDIR"
  File /r "${APP}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall Mix Tag.exe"
  CreateShortcut "$SMPROGRAMS\Mix Tag.lnk" "$INSTDIR\Mix Tag.exe"
  CreateShortcut "$DESKTOP\Mix Tag.lnk" "$INSTDIR\Mix Tag.exe"
  WriteRegStr HKCU "Software\Mix Tag" "" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Mix Tag"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${KEY}" "Publisher" "sBranha"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Mix Tag.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall Mix Tag.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "--force-run" $R1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\Mix Tag.exe"'
  ${EndIf}
SectionEnd
Section "Uninstall"
  !insertmacro CLOSE
  Delete "$DESKTOP\Mix Tag.lnk"
  Delete "$SMPROGRAMS\Mix Tag.lnk"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\LICENSE*"
  Delete "$INSTDIR\Mix Tag.exe"
  Delete "$INSTDIR\Uninstall Mix Tag.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\Mix Tag"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Mix Tag"
SectionEnd
