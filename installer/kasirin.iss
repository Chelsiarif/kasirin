; Dipakai .github/workflows/release.yml: ISCC /DAppVersion=x.y.z installer\kasirin.iss (setelah npm run build:exe).
#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif

[Setup]
AppId={{7B0E2C4A-5B1D-4E7C-9B7F-3C2A9E51D6A4}
AppName=Kasirin
AppVersion={#AppVersion}
; Per pengguna: tanpa admin, dan folder data di sebelah exe tetap bisa ditulis.
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\Kasirin
DisableProgramGroupPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=Kasirin-Setup-{#AppVersion}
SetupIconFile=..\dist\kasirin\kasirin.ico
UninstallDisplayIcon={app}\kasirin.ico
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=force

[Tasks]
Name: desktopicon; Description: "Buat ikon Kasirin di Desktop"

[InstallDelete]
; Buang aset versi lama. Folder data dan .env tidak pernah disentuh.
Type: filesandordirs; Name: "{app}\web"
Type: filesandordirs; Name: "{app}\migrations"

[Files]
; Sebutkan satu per satu agar data\ atau .env dari uji lokal tidak ikut terbungkus.
Source: "..\dist\kasirin\kasirin.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\dist\kasirin\kasirin.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\dist\kasirin\web\*"; DestDir: "{app}\web"; Flags: ignoreversion recursesubdirs
Source: "..\dist\kasirin\migrations\*"; DestDir: "{app}\migrations"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\Kasirin"; Filename: "{app}\kasirin.exe"; WorkingDir: "{app}"; IconFilename: "{app}\kasirin.ico"; Flags: runminimized
Name: "{autodesktop}\Kasirin"; Filename: "{app}\kasirin.exe"; WorkingDir: "{app}"; IconFilename: "{app}\kasirin.ico"; Flags: runminimized; Tasks: desktopicon
; Hanya di menu Start, bukan di Desktop: dipakai saat pemilik lupa PIN.
Name: "{autoprograms}\Reset PIN Pemilik Kasirin"; Filename: "{app}\kasirin.exe"; Parameters: "--reset-pin"; WorkingDir: "{app}"; IconFilename: "{app}\kasirin.ico"

[Run]
Filename: "{app}\kasirin.exe"; WorkingDir: "{app}"; Description: "Buka Kasirin sekarang"; Flags: nowait postinstall skipifsilent runminimized

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/f /im kasirin.exe"; Flags: runhidden; RunOnceId: "stop"
