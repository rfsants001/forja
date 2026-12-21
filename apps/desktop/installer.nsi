Unicode true
RequestExecutionLevel user
Name "Forja"
VIProductVersion "${FORJA_VERSION}.0"
VIAddVersionKey "ProductName" "Forja"
VIAddVersionKey "FileDescription" "Instalador do Forja"
VIAddVersionKey "LegalCopyright" "Forja · MIT"
VIAddVersionKey "FileVersion" "${FORJA_VERSION}"
VIAddVersionKey "ProductVersion" "${FORJA_VERSION}"
OutFile "../../dist/desktop/Forja-Windows-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Forja"
SetCompressor zlib
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Forja"
!include "MUI2.nsh"
!define MUI_ICON "forja.ico"
!define MUI_UNICON "forja.ico"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"
Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "../../dist/desktop/Forja-win32-x64/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$SMPROGRAMS\Forja.lnk" "$INSTDIR\Forja.exe" "" "$INSTDIR\resources\app\forja.ico" 0
  WriteRegStr HKCU "${KEY}" "DisplayName" "Forja"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${FORJA_VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Forja.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\Forja.lnk"
  !include "../../dist/desktop/installed-files.nsh"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
