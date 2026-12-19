# Meteo ANM – capturi zilnice

În fiecare dimineață la **05:00 (ora României)**, un robot din cloud (GitHub Actions) deschide
[meteoromania.ro](https://www.meteoromania.ro/) și face câte o captură de ecran pentru:

- Alexandria
- Roșiorii de Vede
- Videle
- Turnu Măgurele

Fiecare captură arată ca pe site: harta cu fereastra stației deschisă și, dedesubt, cele 4 carduri,
cu stația aleasă pe primul loc. Nu ai nevoie de niciun calculator pornit.

Pozele apar în aplicație, unde le poți vedea mare și descărca una câte una sau toate 4 într-un ZIP.
Aplicația se instalează pe calculator (Windows/Mac, din Chrome sau Edge) și pe Android (din Chrome).

## Cum funcționează

| Parte | Unde | Ce face |
|---|---|---|
| `scripts/capture.js` | robotul | deschide site-ul ANM, alege stația, deschide fereastra ei pe hartă și face captura |
| `scripts/run-daily.js` | robotul | așteaptă ora 05:00, verifică să fie datele de azi (de la ora 04:00), salvează ziua și ZIP-ul |
| `scripts/build-index.js` | robotul | păstrează ultimele 30 de zile și scrie lista pentru aplicație |
| `.github/workflows/capturi.yml` | GitHub | pornește robotul zilnic și publică aplicația cu pozele |
| `app/` | aplicația | lista pe zile, previzualizare, descărcare, instalare |

Pozele se păstrează pe ramura `capturi`, rescrisă la fiecare rulare, ca proiectul să nu crească la nesfârșit.

## Aplicațiile Android și Windows

Ultimele versiuni se descarcă de aici:

- Android: https://github.com/turtoiusebastian-lab/meteo-anm-capturi/releases/latest/download/MeteoANM.apk
- Windows: https://github.com/turtoiusebastian-lab/meteo-anm-capturi/releases/latest/download/MeteoANM-Setup.exe

Le construiește automat workflow-ul `.github/workflows/aplicatii.yml` (din `android/` și `desktop/`).
Ambele aplicații deschid lista de capturi, așa că pozele noi apar fără să reinstalezi nimic.
Pozele descărcate ajung în **Descărcări/Meteo ANM**, pe telefon și pe calculator.

Cheia de semnare Android se generează la fiecare construire. Dacă vreodată instalezi un APK mai nou,
dezinstalează întâi versiunea veche. Ca să poți actualiza direct, pune o cheie fixă în secretele
depozitului `ANDROID_KEYSTORE_B64` și `ANDROID_KEYSTORE_PASSWORD` (alias `meteoanm`).

## Configurare (o singură dată)

1. Pune proiectul pe GitHub. Aplicația se publică prin GitHub Pages: gratuit, merge doar dacă depozitul
   e **public**; pentru un depozit **privat** îți trebuie un abonament plătit GitHub (Pro sau Team).
   Pozele se fac oricum și se salvează pe ramura `capturi`, chiar dacă Pages nu e pornit.
2. Pe GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Pe GitHub: **Actions → Capturi meteo ANM → Run workflow**, ca să faci primele capturi chiar acum.
4. Deschide adresa aplicației: `https://<utilizatorul-tău>.github.io/<numele-depozitului>/`.

### Instalarea aplicației

- **Calculator (Chrome sau Edge):** deschide adresa și apasă **Instalează aplicația**
  (sau iconița de instalare din bara de adrese). Apare ca program, cu iconiță pe desktop.
- **Android (Chrome):** deschide adresa, apoi meniul ⋮ → **Instalează aplicația**
  (sau **Adaugă pe ecranul de pornire**).

## De știut

- GitHub poate porni robotul cu câteva minute întârziere. Robotul pornește din timp și așteaptă singur ora 05:00.
- Dacă la 05:00 ANM nu a publicat încă datele de la 04:00, robotul reîncearcă la 5 minute, timp de cel mult 45 de minute.
- Dacă ANM schimbă aspectul site-ului, robotul poate da eroare. GitHub îți trimite atunci un e-mail
  despre rularea eșuată, iar `scripts/capture.js` trebuie ajustat.
- Într-un depozit privat, GitHub oferă gratuit 2.000 de minute de rulare pe lună. Robotul folosește
  în jur de 15–20 de minute pe zi, adică aproximativ 500–600 pe lună.
- Dacă depozitul nu are deloc activitate timp de 60 de zile, GitHub poate opri rularea programată.
  O repornești din **Actions → Capturi meteo ANM → Enable workflow**.

## Rulare locală (opțional)

```bash
npm install
npx playwright install chromium
npm run test-capturi
```

Pozele apar în `arhiva/capturi/<data>/`.
