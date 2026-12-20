#!/usr/bin/env bash
# Test automat pe emulator: instalează aplicația, apasă "Descarcă" la o poză și la ZIP,
# apoi verifică dacă poza a ajuns în Galerie și ZIP-ul în Descărcări.
# Folosire: bash test-emulator.sh <apk-de-test> <folder-rezultate>
set -u
APK="$1"
OUT="${2:-rezultate}"
mkdir -p "$OUT"
PKG=ro.meteoanm.capturi
API=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
echo "Android API $API"

adb install -r -g "$APK"

# Pornire de încălzire: emulatorul abia pornit are nevoie de timp pentru rețea și WebView.
adb shell am start -W -n $PKG/.MainActivity
sleep 40
adb exec-out screencap -p > "$OUT/ecran-pornire.png"

ruleaza() {
  local selector="$1" eticheta="$2"
  adb shell am force-stop $PKG
  adb shell "am start -W -n $PKG/.MainActivity --es test_apasa '$selector'"
  sleep 45
  adb exec-out screencap -p > "$OUT/ecran-$eticheta.png"
}

eroare=0

ruleaza ".captura a[download]" poza
if [ "$API" -ge 29 ]; then
  POZE=$(adb shell content query --uri content://media/external/images/media --projection _display_name:relative_path | tr -d '\r')
else
  POZE=$(adb shell ls -l "/sdcard/Pictures/Meteo\ ANM/" 2>&1 | tr -d '\r')
fi
echo "Poze găsite: $POZE"
if echo "$POZE" | grep -q "ANM_.*\.png"; then echo "OK poza e în Galerie (Imagini/Meteo ANM)"; else echo "EȘEC: poza nu e în Galerie"; eroare=1; fi

ruleaza ".zi-antet a[download]" zip
if [ "$API" -ge 29 ]; then
  ZIPURI=$(adb shell content query --uri content://media/external/downloads --projection _display_name:relative_path | tr -d '\r')
else
  ZIPURI=$(adb shell ls -l "/sdcard/Download/Meteo\ ANM/" 2>&1 | tr -d '\r')
fi
echo "ZIP-uri găsite: $ZIPURI"
if echo "$ZIPURI" | grep -q "ANM_.*\.zip"; then echo "OK ZIP-ul e în Descărcări/Meteo ANM"; else echo "EȘEC: ZIP-ul nu e în Descărcări"; eroare=1; fi

# Verificăm că fișierele sunt întregi (PNG/ZIP valide).
if [ "$API" -ge 29 ]; then
  adb shell 'ls /sdcard/Pictures/Meteo\ ANM/ /sdcard/Download/Meteo\ ANM/' || true
fi
adb pull "/sdcard/Pictures/Meteo ANM/" "$OUT/poze" >/dev/null 2>&1 || true
adb pull "/sdcard/Download/Meteo ANM/" "$OUT/zip" >/dev/null 2>&1 || true
find "$OUT" -type f \( -name '*.png' -o -name '*.zip' \) -exec file {} \; || true
adb logcat -d -s MeteoANM:V chromium:W AndroidRuntime:E > "$OUT/logcat.txt" || true
echo "--- jurnal aplicație ---"; grep -E "MeteoANM" "$OUT/logcat.txt" | tail -30 || true

exit $eroare
