#!/usr/bin/env bash
# Test automat pe emulator: instalează aplicația, apasă "Descarcă" la o poză, la un PDF și la ZIP,
# apoi verifică dacă poza a ajuns în Galerie, iar PDF-ul și ZIP-ul în Descărcări.
# Aplicația deschide site-ul adevărat, deci întâi așteptăm ca pagina cu PDF-uri să fie publicată.
# Folosire: bash test-emulator.sh <apk-de-test> <folder-rezultate>
set -u
APK="$1"
OUT="${2:-rezultate}"
mkdir -p "$OUT"
PKG=ro.meteoanm.capturi
API=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
echo "Android API $API"

SITE=https://turtoiusebastian-lab.github.io/meteo-anm-capturi
for i in $(seq 1 30); do
  curl -fsS "$SITE/capturi/index.json?t=$i" | tr -d '\n' | grep -q '"poze".*"numePdf"' && break
  [ "$i" = 30 ] && { echo "EȘEC: site-ul publicat nu are încă pozele în formatul nou"; exit 1; }
  sleep 10
done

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

ruleaza "[data-baza=turnu] >> .captura a[download]" poza
if [ "$API" -ge 29 ]; then
  POZE=$(adb shell content query --uri content://media/external/images/media --projection _display_name:relative_path | tr -d '\r')
else
  POZE=$(adb shell ls -l "/sdcard/Pictures/Meteo\ ANM/" 2>&1 | tr -d '\r')
fi
echo "Poze găsite: $POZE"
if echo "$POZE" | grep -q "ANM_.*\.png"; then echo "OK poza e în Galerie (Imagini/Meteo ANM)"; else echo "EȘEC: poza nu e în Galerie"; eroare=1; fi

descarcari() {
  if [ "$API" -ge 29 ]; then
    adb shell content query --uri content://media/external/downloads --projection _display_name:relative_path:mime_type | tr -d '\r'
  else
    adb shell ls -l "/sdcard/Download/Meteo\ ANM/" 2>&1 | tr -d '\r'
  fi
}

ruleaza "[data-baza=turnu] >> .captura a.btn-pdf" pdf
PDFURI=$(descarcari)
echo "PDF-uri găsite: $PDFURI"
DATA='[0-9]{2}\.[0-9]{2}\.[0-9]{4}'
if echo "$PDFURI" | grep -qE "Situatie Meteo [A-Za-z ]+ $DATA - $DATA( ora [0-9.]+)?\.pdf(,|$)"; then echo "OK PDF-ul e în Descărcări/Meteo ANM"; else echo "EȘEC: PDF-ul nu e în Descărcări"; eroare=1; fi

ruleaza "a.btn-zip" zip
ZIPURI=$(descarcari)
echo "Descărcări găsite: $ZIPURI"
if echo "$ZIPURI" | grep -q "ANM_.*\.zip"; then echo "OK ZIP-ul e în Descărcări/Meteo ANM"; else echo "EȘEC: ZIP-ul nu e în Descărcări"; eroare=1; fi

# Verificăm că fișierele sunt întregi (PNG/PDF/ZIP valide).
if [ "$API" -ge 29 ]; then
  adb shell 'ls /sdcard/Pictures/Meteo\ ANM/ /sdcard/Download/Meteo\ ANM/' || true
fi
adb pull "/sdcard/Pictures/Meteo ANM/" "$OUT/poze" >/dev/null 2>&1 || true
adb pull "/sdcard/Download/Meteo ANM/" "$OUT/descarcari" >/dev/null 2>&1 || true
find "$OUT" -type f \( -name '*.png' -o -name '*.pdf' -o -name '*.zip' \) -exec file {} \; || true
PDF=$(find "$OUT/descarcari" -name '*.pdf' | head -1)
if [ -n "$PDF" ] && [ "$(head -c 5 "$PDF")" = "%PDF-" ] && [ "$(tail -c 6 "$PDF")" = "%%EOF" ]; then echo "OK PDF-ul e întreg"; else echo "EȘEC: PDF-ul din telefon nu e întreg"; eroare=1; fi
adb logcat -d -s MeteoANM:V chromium:W AndroidRuntime:E > "$OUT/logcat.txt" || true
echo "--- jurnal aplicație ---"; grep -E "MeteoANM" "$OUT/logcat.txt" | tail -30 || true

exit $eroare
