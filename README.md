# Meteo ANM – capturi zilnice

În fiecare noapte, un robot din cloud (GitHub Actions) deschide [meteoromania.ro](https://www.meteoromania.ro/)
și face poze ale situației meteo pentru cele 4 baze:

- Alexandria
- Roșiorii de Vede
- Videle
- Turnu Măgurele

Fiecare captură arată ca pe site: harta cu fereastra stației deschisă și, dedesubt, cele 4 carduri,
cu stația aleasă pe primul loc. Nu ai nevoie de niciun calculator pornit.

| Ora afișată de ANM în poză | Poze pentru fiecare bază |
|---|---|
| 02:00, 03:00, 04:00, 05:00, 06:00 | câte una |
| **07:00** (cea mai importantă) | **patru**, la cel puțin 8 minute una de alta |

ANM publică datele unei ore la câteva minute după oră, deci poza de la „07:00” se face puțin după 07:00.

Aplicația arată data și cele 4 baze; apeși pe o bază și îi vezi pozele, cu ora 07:00 prima.
Pozele apar în aplicație, unde le poți vedea mare și descărca una câte una sau toate 4 într-un ZIP.
Fiecare poză se poate descărca și ca **PDF** (A4 culcat), cu numele
`Situatie Meteo <stația> <ziua precedentă> - <ziua pozei>.pdf`,
de exemplu `Situatie Meteo Turnu Magurele 20.12.2026 - 21.12.2026.pdf`.
Aplicația se instalează pe calculator (Windows/Mac, din Chrome sau Edge) și pe Android (din Chrome).

## Cum funcționează

| Parte | Unde | Ce face |
|---|---|---|
| `scripts/capture.js` | robotul | deschide site-ul ANM, alege stația, deschide fereastra ei pe hartă și face captura |
| `scripts/program.js` | robotul | orele, numărul de poze și deciziile (testate în `test/`) |
| `scripts/robot.js` | robotul | veghea de noapte: întreabă ANM din minut în minut, face pozele lipsă, le salvează |
| `scripts/pdf.js` | publicarea | face câte un PDF din fiecare poză, la fiecare publicare (și pentru zilele vechi) |
| `scripts/build-index.js` | robotul | păstrează toate pozele 5 zile, apoi doar cea de la 07:00 până la 30 de zile, și scrie lista |
| `.github/workflows/capturi.yml` | GitHub | pornește robotul |
| `.github/workflows/publica.yml` | GitHub | publică aplicația cu pozele, după fiecare rundă |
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
Doar versiunile de dinainte de 1.0.8 trebuie dezinstalate o dată. Dacă secretele lipsesc, se generează o cheie
nouă la fiecare construire și aplicația veche trebuie dezinstalată de fiecare dată.

## Configurare (o singură dată)

1. Pune proiectul pe GitHub. Aplicația se publică prin GitHub Pages: gratuit, merge doar dacă depozitul
   e **public**; pentru un depozit **privat** îți trebuie un abonament plătit GitHub (Pro sau Team).
   Pozele se fac oricum și se salvează pe ramura `capturi`, chiar dacă Pages nu e pornit.
2. Pe GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Pe GitHub: **Actions → Capturi meteo ANM → Run workflow**, cu câmpul de test completat cu ora curentă (de ex. `11:1`),
   ca să faci primele poze chiar acum.
4. Deschide adresa aplicației: `https://<utilizatorul-tău>.github.io/<numele-depozitului>/`.

### Instalarea aplicației

- **Calculator (Chrome sau Edge):** deschide adresa și apasă **Instalează aplicația**
  (sau iconița de instalare din bara de adrese). Apare ca program, cu iconiță pe desktop.
- **Android (Chrome):** deschide adresa, apoi meniul ⋮ → **Instalează aplicația**
  (sau **Adaugă pe ecranul de pornire**).

## De știut

- GitHub pornește rulările programate cu întârzieri mari (am văzut peste 6 ore). De aceea robotul e cerut din oră în oră
  de după-amiază, stă de veghe până la 02:00 și își cheamă singur înlocuitorul (o rulare ține cel mult 6 ore).
- La 06:50 robotul mai cheamă o rulare, care stă la rând: dacă cea activă cade, continuă ea.
- Fiecare bază e independentă. Dacă ANM nu publică o bază la o oră, celelalte se fac oricum,
  iar aplicația arată „Fără poză de la ora 07:00” la baza care lipsește.
- Dacă o bază nu are poză de la 07:00, robotul face una cu prima oră afișată după aceea (până la 12:00).
- PDF-urile de la 07:00 au numele oficial; la celelalte ore numele se termină cu ora, de ex. `ora 05.00`.
- Dacă ANM schimbă aspectul site-ului, robotul poate da eroare. GitHub îți trimite atunci un e-mail
  despre rularea eșuată, iar `scripts/capture.js` trebuie ajustat.
- Dacă depozitul nu are deloc activitate timp de 60 de zile, GitHub poate opri rularea programată.
  O repornești din **Actions → Capturi meteo ANM → Enable workflow**.

## Rulare locală (opțional)

```bash
npm install
npx playwright install chromium
npm run capturi   # face pe loc cele 4 poze, în folderul out/
npm test
```
