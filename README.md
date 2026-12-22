# Filterpasset (arbetsnamn)

Webbplats för filterabonnemang till frånluftsvärmepumpar och FTX-aggregat. Drivs av Ilma group.

**Status:** testversion. Sajten är dold för sökmotorer, och betalning, SMS och e-post är simulerade.
**Adress:** https://almirbabovic-bit.github.io/Filterpasset/

## Så ändrar du innehåll

Allt publiceras automatiskt när du sparar en ändring på `main`. Det tar ungefär en minut. Följ körningen under fliken **Actions**.

| Vad | Fil |
|---|---|
| Lägga till eller ändra en modell | `data/modeller.json` |
| Filtermått, filterklass, pris, källor | `data/filter.json` |
| Namn, org.nr, e-post, leveransvecka, testläge | `site.config.json` |
| Texter på sidorna | `build.mjs` |
| Vad en leverans innehåller och hur ofta | `erbjudande` i `site.config.json` |
| Utseende | `assets/site.css` |
| Filterbilder | `verktyg/README.md` |
| Sök, kassa, Mina sidor, ånger | `assets/site.js` |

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

Sätt `"pris": 449` (kr inkl. moms per leverans) på filtret i `data/filter.json`. Tills dess visas `testpris`, som är förslaget från kalkylen. Testpriser är prickade under och syns bara i testläge. Saknas även testpris visas en gul platshållare.

## Testläge

I `site.config.json`:

- `"testlage": true` visar testraden högst upp, testpriserna, testpanelen (mätvärden och händelselogg) och UX- och juridikanteckningarna.
- `"doljForSokmotorer": true` ger `noindex` på alla sidor och en `robots.txt` som stänger ute sökmotorer.

Sätt båda till `false` först när sajten ska lanseras.

## Koppla Mina sidor till Stripe

1. I Stripe: öppna inställningarna för kundportalen och klicka på **Activate link**.
2. Slå på uppsägning, byte av kort, leveransadress, byte av intervall och paus.
3. Klistra in länken som `"stripePortal"` i `site.config.json`. Då ersätts testversionen av Mina sidor av en inloggning hos Stripe.

Att tänka på:
- Första leveransen ligger som provperiod i Stripe. Ändrar kunden något under den tiden avslutas provperioden och kortet dras direkt, om inte `trial_update_behavior` ställs om så att provperioden behålls. Testa det först.
- Kunden kan pausa först när provperioden är slut, och en gång per tolv månader.

## Bygga lokalt (valfritt)

```
node build.mjs
npx serve _site
```

Kräver Node 18 eller senare. Inga paket behöver installeras.

## Gå tillbaka till en tidigare design

Versionen före omgörningen 22 december 2026 finns i historiken som commit `6917e33`. Återställ genom att be Claude göra det, eller kör `git revert`.

## Kvar innan lansering

- [ ] Verifiera filterdata med grossist. Se `status` och `kommentar` per filter.
- [ ] Riktiga priser. Beslut om frakten ingår (`fraktIngar`) och om abonnemang och engångsköp ska kosta lika mycket.
- [ ] Underlag från leverantören för de tre löftena på startsidan (mått, testrapport ISO 16890, tryckfall). Ta bort dem annars.
- [ ] Villkor för "Fel filter? Vi skickar rätt eller betalar tillbaka."
- [ ] Riktig Stripe-integration. Kort sparas och dras vid leverans (`trial_end`), uppsägning via Stripes kundportal.
- [ ] Villkor, integritetspolicy och cookieförteckning granskade av jurist.
- [ ] Formulering på beställningsknappen och ångerfunktionen kontrollerade mot distansavtalslagen.
- [ ] Egna foton på filter och typskyltar, eller bilder med tillstånd. Filterbilderna är 3D-bilder.
- [ ] **Byt webbhotell.** GitHub Pages får inte användas för e-handel. Koppla repot till ett annat webbhotell.
- [ ] Företagsuppgifter i `site.config.json`: org.nr, e-post, adress, eventuellt telefon.
- [ ] Välj leverantörer (frakt, SMS, e-post, webbhotell, bokföring), skriv biträdesavtal och fyll i dem i integritetspolicyn.
- [ ] Namn och domän. Byt `bas` i `site.config.json` till `/` vid egen domän.
- [ ] SMS- och e-postleverantör.
