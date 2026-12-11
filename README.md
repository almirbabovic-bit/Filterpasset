# Filterpasset (arbetsnamn)

Webbplats för filterabonnemang till frånluftsvärmepumpar och FTX-aggregat. Drivs av Ilma group.

**Status:** testversion. Sajten är dold för sökmotorer, och betalning, SMS och e-post är simulerade.
**Adress:** https://almirbabovic-bit.github.io/filterpasset/

## Så ändrar du innehåll

Allt publiceras automatiskt när du sparar en ändring på `main`. Det tar ungefär en minut. Följ körningen under fliken **Actions**.

| Vad | Fil |
|---|---|
| Lägga till eller ändra en modell | `data/modeller.json` |
| Filtermått, filterklass, pris, källor | `data/filter.json` |
| Namn, org.nr, e-post, leveransvecka, testläge | `site.config.json` |
| Texter på sidorna | `build.mjs` |
| Utseende | `assets/site.css` |
| Sök, guide, kassa, ånger, uppsägning | `assets/site.js` |

Redigera direkt på github.com: öppna filen, klicka på pennan, ändra och välj **Commit changes**.

### Lägga till en modell

Kopiera en rad i `data/modeller.json` och ändra den:

```json
{ "id": "nibe-f750", "typ": "franluft", "tillverkare": "NIBE", "modell": "F750", "filter": "nibe-445", "sokord": ["Fighter F750"] }
```

- `id` blir adressen: `/modell/nibe-f750/`. Bara a–z, 0–9 och bindestreck.
- `typ` är `franluft` eller `ftx`.
- `filter` ska matcha en nyckel i `data/filter.json`.
- `sokord` (valfritt) är andra namn folk söker på.
- `undertyp`, `antal`, `notis`, `extraDelar` är valfria.

Om något är fel stoppas bygget, och felet står i klartext under **Actions**. Sajten som redan ligger ute påverkas inte.

### Priser

Sätt `"pris": 349` (kr inkl. moms per leverans) på filtret i `data/filter.json`. Tills dess visas en gul platshållare.

## Testläge

I `site.config.json`:

- `"testlage": true` visar den gula testbannern, testpanelen (mätvärden och händelselogg) och UX- och juridikanteckningarna.
- `"doljForSokmotorer": true` ger `noindex` på alla sidor och en `robots.txt` som stänger ute sökmotorer.

Sätt båda till `false` först när sajten ska lanseras.

## Bygga lokalt (valfritt)

```
node build.mjs
npx serve _site
```

Kräver Node 18 eller senare. Inga paket behöver installeras.

## Kvar innan lansering

- [ ] Verifiera filterdata med grossist. Se `status` och `kommentar` per filter.
- [ ] Priser, frakt och rabatt för abonnemang.
- [ ] Riktig Stripe-integration. Kort sparas och dras vid leverans (`trial_end`), uppsägning via Stripes kundportal.
- [ ] Villkor, integritetspolicy och cookieförteckning granskade av jurist.
- [ ] Formulering på beställningsknappen och ångerfunktionen kontrollerade mot distansavtalslagen.
- [ ] Egna foton på aggregat och typskyltar, eller bilder med tillstånd.
- [ ] Namn och domän. Byt `bas` i `site.config.json` till `/` vid egen domän.
- [ ] SMS- och e-postleverantör.
