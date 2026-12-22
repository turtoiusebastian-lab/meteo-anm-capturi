# Meteo ANM – capturi zilnice

În fiecare dimineață, la **04:40 (ora României)** și cel târziu la **05:00**, un robot din cloud (GitHub Actions) deschide
[meteoromania.ro](https://www.meteoromania.ro/) și face câte o captură de ecran pentru:

- Alexandria
- Roșiorii de Vede
- Videle
- Turnu Măgurele

Fiecare captură arată ca pe site: harta cu fereastra stației deschisă și, dedesubt, cele 4 carduri,
cu stația aleasă pe primul loc. Nu ai nevoie de niciun calculator pornit.

Pozele apar în aplicație, unde le poți vedea mare și descărca una câte una sau toate 4 într-un ZIP.
Fiecare poză se poate descărca și ca **PDF** (A4 culcat), cu numele
`Situatie Meteo <stația> <ziua precedentă> - <ziua pozei>.pdf`,
de exemplu `Situatie Meteo Turnu Magurele 20.12.2026 - 21.12.2026.pdf`.
Aplicația se instalează pe calculator (Windows/Mac, din Chrome sau Edge) și pe Android (din Chrome).

## Cum funcționează

| Parte | Unde | Ce face |
|---|---|---|
| `scripts/capture.js` | robotul | deschide site-ul ANM, alege stația, deschide fereastra ei pe hartă și face captura |
| `scripts/run-daily.js` | robotul | „veghea” de noapte până la 04:40, pozele (cu datele de la 04:00), ZIP-ul și arhiva |
| `scripts/pdf.js` | publicarea | face câte un PDF din fiecare poză, la fiecare publicare (și pentru zilele vechi) |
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
Pe calculator, pozele (PNG), PDF-urile și ZIP-ul descărcate apar **direct pe Desktop**.
Pe telefon, pozele apar în **Galerie** (Imagini/Meteo ANM), iar PDF-urile și ZIP-ul în **Descărcări/Meteo ANM**.
Salvarea PDF-urilor pe telefon cere aplicația Android cu PDF (din 22 decembrie 2026); cea veche propune actualizarea.
La fiecare construire, descărcarea e testată automat pe Windows și pe telefoane Android simulate (Android 9 și 14).

Aplicația Android e semnată cu o cheie fixă, ținută în secretele depozitului `ANDROID_KEYSTORE_B64` și
`ANDROID_KEYSTORE_PASSWORD` (alias `meteoanm`), așa că versiunile noi se instalează direct peste cele vechi.
Doar versiunile de dinainte de 1.0.7 trebuie dezinstalate o dată. Dacă secretele lipsesc, se generează o cheie
nouă la fiecare construire și aplicația veche trebuie dezinstalată de fiecare dată.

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

- GitHub pornește rulările programate cu întârzieri mari (pe 20 decembrie 2026: peste 5 ore). De aceea robotul
  pornește de seara și „stă de veghe” până la 04:40. O rulare GitHub poate dura cel mult 6 ore, așa că după
  4 ore de veghe robotul își pornește singur o rulare nouă, care continuă.
- Dacă la 04:40 ANM nu a publicat încă datele de la 04:00, robotul reîncearcă la 4 minute, până la 05:00.
- Dacă dintr-un motiv excepțional pozele lipsesc după 05:00, robotul le face imediat ce poate (până la 12:00),
  iar aplicația le marchează „făcută târziu”.
- Dacă ANM schimbă aspectul site-ului, robotul poate da eroare. GitHub îți trimite atunci un e-mail
  despre rularea eșuată, iar `scripts/capture.js` trebuie ajustat.
- Dacă depozitul nu are deloc activitate timp de 60 de zile, GitHub poate opri rularea programată.
  O repornești din **Actions → Capturi meteo ANM → Enable workflow**.

## Rulare locală (opțional)

```bash
npm install
npx playwright install chromium
node scripts/run-daily.js captureaza arhiva   # cu FARA_ASTEPTARE=1 FORTEAZA=1 pentru test
```

Pozele apar în `arhiva/capturi/<data>/`.
