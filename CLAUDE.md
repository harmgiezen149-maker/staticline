@AGENTS.md

# Static Line — website

Publieke bandsite plus een besloten deel voor de band, voor het Edese
Static Line. Live op **staticline.nl** vóór de eerste show op **10 november 2026**.

Lees `docs/` voor je code schrijft. Het ontwerp is **v2**, in `design/v2/`: de
homepage uit v1 met beweging als vast onderdeel van de identiteit. Layout,
kleuren en letters zijn die van v1; wat v2 toevoegt staat in
`design/v2/README.md` en `design/v2/MOTION.md`. Al het andere volgt het design
system.

## Stack

| | |
| --- | --- |
| Framework | Next.js 16 (App Router), TypeScript, Turbopack |
| Styling | Tailwind v4, tokens als CSS-variabelen in `styles/tokens.css` |
| Hosting | Vercel, project `staticline`, deployt vanaf GitHub |
| Gedeelde data | via de API van de Band App, **niet** via een gedeelde database |
| Eigen data | eigen Postgres (Neon) bij dit Vercel-project |
| i18n | Nederlands op `/`, Engels op `/en`, als twee echte routes — nooit client-only |

## Hoe dit aan de Band App hangt

De Band App (`harmgiezen149-maker/band-app`) is een aparte applicatie die de band
zelf gebouwd heeft en dagelijks gebruikt. Hij draait op
`https://static-line-bandapp.vercel.app` en heeft een eigen Neon-database.

**Deze site praat met de Band App via HTTP, niet via zijn database.** Zie
`lib/band-app.ts` voor de twee redenen; kort:

1. De Band App draait bij elke deploy `prisma db push` tegen zijn eigen
   productiedatabase, zonder `--accept-data-loss`. Tabellen die deze site daar zou
   aanmaken, laten die build omvallen.
2. De Band App houdt afgeleide velden zelf bij (`Event.mon`/`day`/`time` naast
   `startsAt`, volgorde binnen setlist-secties, kanaalnummering). Rechtstreeks
   schrijven breekt die stil.

Wat deze site zelf bezit — boekingen, nieuwsbriefabonnees, pagina-inhoud — staat
in een eigen database.

**Schrijven gaat ook via HTTP.** `/beheer/bandapp` past de bandgegevens en de
agenda in de Band App aan, via `app/api/site/route.js` daar: een aparte route met
een gedeelde sleutel in de Authorization-kop, omdat het sessiekoekje van die app
op zijn eigen domein staat. Het rekenwerk blijft daar — `fromParts`, `eventView`
en `publicFields` zijn dezelfde helpers die zijn eigen schermen gebruiken, zodat
`mon`/`day`/`time`/`past` niet uit de pas kunnen lopen met `startsAt`. Deze site
stuurt alleen wat de beheerder invulde. Zet die logica nooit aan deze kant.

**De stand van een boekingsaanvraag staat in de Band App, niet hier.** Een
aanvraag via het formulier wordt hier bewaard met alle elf velden — dat is het
archief — én doorgestuurd naar de Band App, waar de band er een pushmelding van
krijgt. Die twee hielden allebei hun eigen status bij en liepen stil uit elkaar.
Nu geeft `/api/booking` daar het id van de nieuwe rij terug, staat dat in
`booking_submissions.band_app_id`, en is de kolom `status` hier een afspiegeling:
`/beheer/boekingen` haalt hem op vóór het lezen en schrijft eerst naar de Band App
voordat hij hier opslaat. Zie `lib/portal/booking-sync.ts`. Draai die volgorde
niet om — dan ontstaat precies weer het verschil dat dit moest oplossen.

Aanvragen zonder `band_app_id` zijn niet gekoppeld: ze kwamen binnen voordat deze
koppeling bestond, of hebben de Band App nooit bereikt. Die houden hun eigen stand.

Moet er een veld bij in de Band App? Dan een **PR op band-app**, strikt additief
(nieuwe kolommen met een default, nooit hernoemen of verwijderen), met
`npm run check:schema` gedraaid. Nooit rechtstreeks naar `main` daar: één push
deployt beide bands en draait `prisma db push` op allebei de productiedatabases.

### Tijdzone — lees dit voor je een datum aanraakt

De Band App bewaart de kloktijd van de band als UTC-onderdelen, bewust zonder
zomertijd: 20:00 staat als `20:00Z` in de database en betekent 20:00 op de klok in
de zaal. Formatteren met `Europe/Amsterdam` zet elke show een uur verkeerd. Gebruik
de helpers in `lib/i18n.ts`, die op UTC formatteren.

## Harde regels

Die komen uit besluiten die al genomen zijn. Niet opnieuw openen in code.

- **Alleen donker thema.** Geen light mode, geen schakelaar, geen `dark:`-varianten.
- **Border radius is overal 0**, zonder uitzondering.
- **Geen schaduwen** behalve de ene drop-shadow op het wordmark in de hero. Geen
  decoratieve verlopen — het enige verloop is de leesbaarheidsoverlay in de hero.
  v2 heeft twee goedgekeurde uitzonderingen en niet meer: de kanaalverschuiving
  (AFW-1, een harde text-shadow in teal en oxiderood, alleen op monolabels die
  decoderen en op knoplabels bij hover) en scanlines (AFW-2, alleen zolang een
  loader, overgang, menu of lightbox opengaat). AFW-3, gloed op de loaderlijn, is
  afgewezen.
- **Beweging volgt `design/v2/MOTION.md`, en niets daarbuiten.** "Ruis → Lijn":
  alles komt binnen als ruis en eindigt als een strakke lijn. De v1-regel "één
  beweging bij het scrollen" is met v2 vervallen. Wat er wel vast staat:
  - **Een begin-toestand staat alleen onder `html.motion`.** Nergens `opacity: 0`
    in een basisstijl. Zonder JavaScript, met minder beweging, of als de
    motion-laag niet binnen 2,5 s start, staat de pagina er zoals het statische
    ontwerp hem tekent. Het script in `components/motion/MotionHead.tsx` zet die
    toestand vóór de eerste paint, met dat vangnet.
  - **Elke sectie blijft een servercomponent.** De markup zegt wat er gebeurt
    (`data-reveal`, `data-decode`, `data-cursor`); één clientcomponent,
    `components/motion/MotionLayer.tsx`, loopt daar na elke paginawissel overheen.
    De logica staat in `lib/motion/`, de CSS in `styles/motion.css`.
  - **Minder beweging is per effect geregeld**, niet met één regel die alles op
    nul zet: een wipe wordt een fade van 160 ms, een entree staat er meteen, de
    loader valt weg. Tabel in MOTION.md §7, uitvoering onderaan `styles/motion.css`.
  - **Geen GSAP, Lenis, Barba of WebGL.** Web Animations API,
    IntersectionObserver en CSS. Lenis noemt het ontwerp optioneel; hij is
    bewust weggelaten, zie `lib/motion/scroll.ts`.
  - **Het besloten deel krijgt alleen de lichte basis**: een rustige overgang en
    een voortgangslijn (`components/motion/CalmLayer.tsx`). Geen loader, ruis,
    decode of cursorlabel.
  - **Geen knoop in `<body>` aanmaken of weghalen buiten React om.** De lagen
    die de motion-laag bedient (loader, overgang, cursorlabel, lightbox,
    voortgangslijn) staan als markup in de layout en worden alleen verborgen.
- **Het wordmark is definitief.** Nooit hertekenen, herkleuren, uitrekken of
  opnieuw natrekken. Gebruik de aangeleverde bestanden zoals ze zijn. Bewegen
  doet hij alleen als geheel (verschuiven, vervagen, en voor de vlucht naar de
  kop gelijkmatig kleiner worden — nooit uitrekken), onthuld wordt hij alleen
  met een masker. In de hero staat hij in de `<h1>` en is hij het LCP-element:
  nooit op `opacity: 0` zetten, ook niet voor een entree.
- **Ruimte komt uit de schaal** (4/8/12/16/24/32/48/64/96). Dat is precies de
  standaardschaal van Tailwind: `p-1` t/m `p-24`. Een eenmalige waarde heeft een
  reden nodig.
- Elk bedienbaar element krijgt `outline: 2px solid var(--focus-ring)` met
  `outline-offset: 2px` op `:focus-visible`. Dat staat één keer in `globals.css`,
  en animeert nooit. Focus geeft dezelfde toestand als hover.
- `--text-faint` (#6B747C) is alleen voor mono-labels van 11–12px. Nooit voor
  lopende tekst.
- **Geen `display` in gedeelde basisklassen.** Zie `components/Button.tsx` voor
  waarom: een `hidden` van de aanroeper verliest dan willekeurig van een
  `inline-flex` uit de basis. Dat geldt dubbel voor `styles/motion.css`: dat
  bestand zit buiten de lagen van Tailwind en wint altijd van een utility.

## Taalroutering — waarom twee root layouts

Er zijn twee root layouts, `app/(nl)` en `app/(en)`, elk met hun eigen
`<html lang>`. De inhoud van een pagina staat één keer in een component; de
routebestanden zijn dun en geven alleen de taal mee.

Dat is niet de voor de hand liggende opzet — één `app/[lang]` met een rewrite in
`proxy.ts` is korter. Die stond er ook, en werkte lokaal. Op Vercel gaf `/`
alleen een 404: dat adres bestond daar niet als route, want het ontstond pas uit
middleware. Het adres dat op de sticker met de QR-code komt te staan, hoort niet
af te hangen van een routeringslaag die zich op twee plekken anders gedraagt.

Nu staan `/` en `/en` allebei gewoon in de routeringstabel en is er geen
middleware meer. De prijs is één dun bestand per pagina per taal.

**Voeg hier geen `[lang]`-segment of taal-rewrite opnieuw aan toe.**

## vercel.json — laat `framework` staan

Het Vercel-project is aangemaakt toen de repo nog leeg was, dus daar is Next.js
nooit gedetecteerd en stond het framework op niets. Gevolg: `vercel build` liep
wel door, maar de deploy serveerde alleen de bestanden uit `public/`. Statische
bestanden werkten, elke pagina gaf een 404 — ook `/en`, dat wél een echte route
is. Dat kostte een ronde zoeken, omdat het inlogscherm van Vercel er een 302
overheen legde en de 404 daardoor niet te zien was.

`"framework": "nextjs"` in `vercel.json` zet dat in de repo vast, zodat het niet
afhangt van een instelling die iemand ooit in de Vercel-interface heeft staan.

### En laat `git.deploymentEnabled` ook staan

Daar staat sinds kort bij dat **alleen `main` uitrolt**. Elke andere tak, de
werktak van een sessie voorop, wordt wel gepusht maar niet gebouwd.

Dat is er niet om previews weg te halen maar om te tellen. Elke commit ging
hiervoor twee keer naar Vercel — één preview voor de tak, één productie voor
`main` — en elke bewaarde deployment houdt zijn eigen kopie van de build. In de
eerste drie dagen van dit project waren dat er ruim zeventig, goed voor meer dan
een gigabyte aan deployment storage, terwijl de andere projecten op een paar
honderd megabyte staan. Dat is geen lek; het is gewoon vaak uitrollen, en de
helft ervan keek niemand ooit na.

De drie regels erin zijn met opzet drie. Vercel zegt niet of een `*` in zo'n
patroon een schuine streep oversteekt, en een taknaam als
`claude/iets-iets` hangt precies op die vraag. `*` en `**` staan er allebei, en
`main` staat er expliciet op `true` omdat bij overlappende patronen één `true`
genoeg is om toch uit te rollen. Zo kan geen van beide antwoorden op die vraag
fout uitpakken.

Wil je een tak tóch een keer live zien, dan kan dat nog steeds met een
handmatige deployment vanuit de Vercel-interface of de API. Dat is een bewuste
handeling in plaats van iets wat vanzelf gebeurt bij elke push.

## Breekpunten

Het ontwerp werkt met twee grenzen, als max-width geschreven: 1024 en 640. In
Tailwind staan ze als min-width, zodat de opbouw mobile-first is:

| prefix | vanaf | het ontwerp noemt dit |
| --- | --- | --- |
| geen | 0 | mobiel (≤640) |
| `sm:` | 641px | tablet |
| `lg:` | 1025px | desktop |

De overige standaardbreekpunten van Tailwind staan uit. Een derde grens die niet
in het ontwerp voorkomt, is een fout die niemand opmerkt.

## Indeling

```
app/(nl)/           Nederlandse routes: /, /agenda, /boeken …
app/(en)/en/        Engelse routes: /en, /en/agenda …
components/         SiteHeader, Hero, NextShow, ShowList, ShowRow, PhotoGrid, SiteFooter, HomePage, …
content/            copy per taal; het type in content/types.ts dwingt af dat beide compleet zijn
lib/                i18n, band-app-koppeling, showmodel, fonts
styles/tokens.css   gegenereerd uit design-system/tokens.json — niet met de hand aanpassen
design/             de design-handoffs, alleen referentie, staat buiten de linter, de build en (via .vercelignore) de deployment
design/v2/          het huidige ontwerp: README, MOTION.md, referentie-HTML, prototype, schermen
styles/motion.css   motion tokens en alle beweging, als gewone CSS
lib/motion/         de motion-laag zonder React: entrees, decode, loader, overgangen, scroll
components/motion/  het head-script, de lagen in de layout en de twee clientcomponenten
design-system/      tokens, brandbook, logo's
docs/               de briefings uit het handover-pakket; 09 is het actuele overzicht van site + Band App
```

`design/v2/reference/` is een zelfstandige HTML-implementatie van de homepage, en
`design/v2/prototype/` een werkend prototype met alle beweging. Allebei
**referentie, geen productiecode** — lees er waarden, structuur en timing uit,
bouw na in React. Kopieer `styles.css` of `motion.js` niet. `design/reference/`
is de v1-versie en staat er alleen nog voor de geschiedenis.

### Waar deze site bewust van v2 afwijkt

- **Routes en inhoud volgen de site, niet het prototype.** `/agenda` en niet
  `/shows`, `/beheer` en niet `/portaal`. Doornroosje, Nijmegen en "drie man" uit
  de handoff zijn voorbeeldtekst; wat er staat komt uit de Band App. De status
  "Releaseshow" wordt niet gebruikt.
- **De taalwissel is een volledige paginalading**, omdat Nederlands en Engels
  elk een eigen root layout hebben (zie hieronder). v2 wil "zelfde pagina,
  labels decoderen"; dat gaat nu over die lading heen: de scrollpositie wordt
  bewaard en op de nieuwe pagina hersteld, en de labels decoderen daar.
- **Letters via `next/font`** en niet de woff2-bestanden uit de handoff: dat is
  al zelf gehost, met preload, en het zijn dezelfde families en gewichten.
- **Het wordmark via `next/image`** en niet de verkleinde webp-bestanden: die
  maakt dezelfde verkleiningen zelf, van het ongewijzigde bronbestand.
- **Geen Lenis.** Zie hierboven.
- **Het menu heeft vijf items en geen drie**: Muziek en Video bestaan als pagina,
  dus ze staan er ook in, met index 01–05. Het kanaal in de overgang tussen
  pagina's ("CH 02 · MUZIEK") heeft hetzelfde nummer: beide komen uit
  `MENU_PATHS` in `lib/motion/routes.ts`. De homepage is CH 00, Boeken CH 06.
- **De loader en de paginawissel zijn ruim twee keer zo traag** als MOTION.md
  voorschrijft, op verzoek: zo waren ze nauwelijks te zien. De tijden staan als
  `--loader-*` en `--pt-*` in `styles/motion.css`, op één plek. Overslaan blijft
  snel, en met minder beweging blijft het een crossfade van 120 ms.
- **De tekst in de loader is minstens tien keer zo groot** als de 11px uit het
  ontwerp: 120px op desktop en tablet, onder elkaar in plaats van naast elkaar.
  Op een telefoon past dat niet — "SEARCHING" op 110px is breder dan het
  scherm — dus daar is de maat begrensd door het langste woord (±55px op
  390px). Zie `.loader__text`.
- **De kop duikt niet weg bij omlaag scrollen**, anders dan MOTION.md §5: op
  verzoek staat hij altijd bovenaan in beeld (gewoon `sticky`). Het wordmark
  erin is groter dan getekend — 36/40/44px hoog in plaats van 16/22 — en de kop
  is daarom overal 68px. Ankers komen eronder uit via `scroll-padding-top` in
  `globals.css`.
- **Het wordmark vliegt op de homepage van de hero naar de kop**, in één
  beweging met het scrollen, in plaats van het docken met een masker uit
  MOTION.md. Op verzoek. Een tweede exemplaar in de kop vliegt (het origineel
  staat in `<main>`, onder de kop), met dezelfde bron zodat de browser niets
  extra ophaalt; het origineel wordt pas na de eerste scrollbeweging
  onzichtbaar en blijft dus het LCP-element. Op het eind neemt het vlakke
  wordmark het over. Het rekenwerk staat in `lib/motion/flight.ts`, met tests;
  met minder beweging of zonder JavaScript staat het kleine wordmark er
  gewoon.
- **De bandfoto's krijgen af en toe een signaalstoring**, op verzoek en niet uit
  MOTION.md: om de 5 à 7,5 seconden verliest één bandfoto in beeld even zijn
  signaal — banden sneeuw en een beeld dat opzij verspringt, 0,6–1 s. Eén klok
  voor de hele pagina, niet één per foto, anders stoort er steeds iets. Geen
  scanlines (die blijven AFW-2). Markup via `<PhotoTexture storing />`, timing in
  `lib/motion/storing.ts`, uiterlijk bij `.foto-storing` in `styles/motion.css`;
  met minder beweging of zonder JavaScript gebeurt er niets.
- **Rode knoppen worden blauw bij hover** (`--accent-alt`), niet lichter rood, op
  verzoek. De tekst wordt dan donker (`--bg-inset`): lichte tekst op dit blauw
  haalt maar 2,6:1, donkere 6,7:1. Geldt voor `.btn--primary` in
  `styles/motion.css` en voor de formulierknoppen, die dit als
  `enabled:hover:bg-accent-alt enabled:hover:text-inset` hebben.
- **Een duur uit CSS lezen gaat via `toMs` in `lib/motion/env.ts`.** De
  minifier schrijft `2200ms` in de gebouwde CSS als `2.2s`; een kale
  `parseFloat` maakt daar 2,2 ms van. Dat is precies wat de loader eerst
  onzichtbaar maakte, en het viel alleen in een productiebuild op.

## Twee ontwerpen: klassiek en microduck

De publieke site heeft twee ontwerpen, te wisselen in **`/beheer/ontwerp`**
(alleen een beheerder, geldt meteen voor iedereen, zonder uitrol). De keuze is
één waarde in `site_content` (sleutel `ontwerp`, zie `lib/design.ts`); de root
layouts zetten hem als `data-ontwerp` op `<html>`.

- **klassiek** is v2 zoals hierboven, en de standaard. Zijn markup is niet
  veranderd: wat microduck nodig heeft, rendert alleen in microduck.
- **microduck** is op verzoek gemaakt naar de productpagina van Pollen
  Robotics' Microduck (het voorstel staat als ontwerp op claude.ai): koppen in
  twee tonen met het laatste woord rood (`KopTekst`), een label in teal
  erboven en een stippenraster erachter (`KopBlok`, beide in
  `components/Kop.tsx`), knoppen met een harde plaat, een schuine looptekst
  met de volgende show in plaats van de rode balk (`components/Ticker.tsx`) en
  de eerstvolgende drie shows als kaarten met een statussticker
  (`components/ShowCard.tsx`). De agenda op `/agenda` blijft een lijst. Alle
  opmaak staat in `styles/microduck.css`, onder `[data-ontwerp="microduck"]`;
  de teksten onder `microduck` in `content/`.

Twee uitzonderingen op de harde regels gelden **alleen in microduck** en zijn
met dat ontwerp goedgekeurd: de plaat achter knoppen en kaarten is een harde
`box-shadow` (geen vervaging, hoek 0 — een vlak, geen schaduw), en de looptekst
en de stickers staan schuin. Daarbuiten blijven de regels zoals ze zijn. Zet
nieuwe opmaak voor microduck altijd onder die selector, nooit in een
basisstijl.

## Wat niet ontworpen is

De handoff dekt alleen de homepage. Alles hieronder is **geëxtrapoleerd** binnen de
bestaande tokens en patronen; er zijn geen nieuwe kleuren, radii, schaduwen of
bewegingen bijgekomen. Elk bestand zegt bovenaan dat het extrapolatie is.

- De bandsectie op de homepage (`components/BandSection.tsx`), tussen de agenda
  en de foto's — volgt de sectiepatronen van `ShowList` en de ledenkaarten van
  `/band`, alleen compacter. De kaarten staan daar in één schuivende rij
  (`components/BandCarousel.tsx`, op verzoek): scroll-snap van de browser, met
  pijlen, een lijn die de positie toont en automatisch doorschuiven dat pauzeert
  bij hover of focus, stopt zodra iemand zelf schuift, uit staat bij minder
  beweging en altijd stil te zetten is. `/band` heeft dezelfde rij, met bredere
  kaarten omdat daar per lid een tekst onder staat. De homepage linkt daar per
  lid naartoe met een anker (`/band#lid-5`): dan staat die kaart links in de
  rij, 32px onder de kop, en schuift de rij niet vanzelf verder. De volgorde
  van de kaarten is bij elke lading anders (op verzoek, anders staat steeds
  dezelfde vooraan): geschud in de browser met `shuffledOrder` uit
  `lib/shuffle.ts`, omdat de pagina's gecachet worden. Bij een anker staat die
  kaart vooraan. Dat
  uitlijnen doet `arriveAtHash` in `lib/motion/reveal.ts`, omdat de browser
  het mis rekende terwijl de sectie nog binnenkwam
- Het Instagram-blok op de homepage (`components/InstagramFeed.tsx`), direct onder
  de shows — de kop van `ShowList` en de tegels van `PhotoGrid`. De posts komen
  via de Instagram API met een gewone `<img>`, niet via `next/image`: de lijst
  met toegestane hosts in `next.config.ts` blijft dicht. Zie lib/instagram.ts
- Het scherm op `/scherm` (`components/screen/ScreenLoop.tsx`, beheer in
  `/beheer/scherm`): de loader "Afstemmen" als doorlopende lus voor een beamer,
  een tv bij de merch of een stream. Eigen teksten, het wordmark tussendoor en
  foto's met een dekking per beeld; ruis en scanlines alleen tijdens de wissel.
  Een vierde root layout, `app/(scherm)`, zonder kop, menu of motion-laag;
  openbaar maar niet gelinkt en `noindex`. De instelling is één JSON-waarde in
  `site_content` (sleutel `scherm`, zie `lib/screen.ts`), en een draaiend
  scherm haalt hem elke tien seconden opnieuw op via `/api/scherm`.
  `?formaat=9:16` in het adres wint van de instelling. Het formaat "eigen" is
  een kader met een zelf ingestelde breedte, hoogte en verschuiving in procenten
  van het scherm, met hulplijnen om het passend te maken: voor een lcd achter
  het glas van een oude beeldbuistelevisie. De ruisduur bij een wissel is
  willekeurig tussen een minimum en een maximum, en het tempo van de wissel
  is instelbaar, van dat van de startanimatie tot een korte flits
  (`transitionTiming`). De beelden komen standaard in
  willekeurige volgorde, in rondes waarin elk beeld zo vaak zit als zijn
  "hoe vaak" (1–5×) en nooit twee keer achter elkaar (`createPlaylist`). De
  ruis is standaard kleurensneeuw zoals op een oude beeldbuis
  (`lib/screen-noise.ts`), op verzoek en naar een foto: blauw, cyaan, groen en
  wit buiten de tokens om. Alleen hier; de grijze ruis van de site blijft er
  als keuze "zwart-wit". Een beeld "Nu speelt" (`source: "nu"`) toont het
  nummer dat de bediener van de podiumweergave in de Band App open heeft, met
  de hoes uit Spotify: `/api/public/live` daar, via `/api/scherm/nu` hier
  (`fetchNowPlaying`). Zolang niemand bedient, slaat het scherm dat beeld over.
  De foto's zijn "onrustig" als op een slecht afgestemde tv (`unrestTiming`):
  ze trillen en flikkeren, met de flikkering onder de 8% zodat het geen flits
  wordt, en verliezen af en toe hun signaal: dan tekent `lib/screen-warp.ts`
  de foto regel voor regel op een canvas, golvend, gescheurd, rollend en met
  stroken sneeuw en zwart, naar een filmpje met een testbeeld. De tekst staat
  stil, en ligt boven de ruis over het beeld en de glitchbanden, zodat hij
  scherp blijft; alleen de wissel zelf gaat eroverheen. Het wordmark ademt
  licht (3% groter en kleiner) en trilt bij "Onrustig beeld" mee, maar
  alleen als geheel, met `scale` en `translate`: nooit flikkeren of
  herkleuren. Daarbovenop zit een posterlaag naar het microduck-ontwerp
  (het voorstel staat als ontwerp op claude.ai), die per onderdeel aan en uit
  staat in `/beheer/scherm` en standaard uit is: een stijl "microduck"
  (`style`: teal label, Oswald in twee tonen met het laatste woord als rood
  blok, en in die stijl het nummer van "Nu speelt" als hoes-kaart met plaat),
  een schuine looptekst onderin (`ticker`: de volgende show, het nummer dat nu
  speelt en een eigen tekst, elk los aan te zetten), een stippenraster over de
  foto's (`raster`, 0–100) en een sticker per beeld (`sticker`, met
  `stickers` om ze allemaal te verbergen). Een beeld "Volgende show"
  (`source: "show"`) toont de eerstvolgende show als kaart met de status als
  sticker, via `/api/scherm/show`; zonder komende show slaat het scherm dat
  beeld over. Alle opmaak staat in `styles/screen.css` onder `.scr--microduck`
  en de andere `scr__`-klassen van de posterlaag; met alles uit ziet het
  scherm er precies zo uit als ervoor. De wachtstand (`standby`, standaard
  uit) is voor een tv die de hele avond aan blijft: zolang niemand in de Band
  App de podiumweergave bedient, toont het scherm alleen ruis, zonder
  looptekst en zonder beeld eronder. Start iemand de bediening, dan beginnen
  de beelden; stopt hij, dan gaat het scherm na het beeld dat er staat terug.
  Het scherm leest dat uit `live` van `/api/scherm/nu`, dus de Band App weet
  er niets van. Pas na 20 s zonder bediening telt hij als gestopt
  (`STANDBY_GRACE_MS`), zodat een gemiste verbinding in de zaal het scherm niet
  midden in de set naar ruis zet. Het voorbeeld in het beheer negeert de
  wachtstand. Vanaf het podium is het scherm bij te sturen in de Band App
  (📺 in de podiumweergave, of `/scherm` daar), zodat niemand aan de browser
  hoeft die presenteert: wachtstand, looptekst, stijl, tempo, per beeld aan
  of uit (`on`) en "nu naar het volgende beeld" (`skip`, een tijdstempel die
  een draaiend scherm bij de volgende ophaalronde laat doorspringen). De Band
  App praat met `/api/scherm/bediening` met `SITE_API_TOKEN`, zoals bij
  `/api/abonnees`; wat er mag staat in `lib/screen-remote.ts`, en opslaan gaat
  voor beheer en app via `storeScreen` in `lib/screen-store.ts`. Het scherm
  houdt het apparaat wakker (ook een telefoon in Samsung DeX): de Screen Wake
  Lock, opnieuw aangevraagd zodra Android hem intrekt, bij volledig scherm en
  bij elke tik, met daarnaast een stil filmpje van twee pixels
  (`public/assets/scherm-wakker.*`) als reserve. Bij een cursorbeweging staat
  rechtsboven of dat lukt
- "Waar we vandaan komen" op `/grunge` (`components/pages/GrungePage.tsx`),
  naar het verslag en de slides van de band, met een instapblok op de
  homepage tussen de band en de foto's (`components/OriginsTeaser.tsx`) en een
  link in de voettekst; niet in het menu, daar zijn vijf items vol. Het ontwerp
  staat op claude.ai ("Grunge-pagina voor staticline.nl"). Een zender met elf
  kanalen, zoals de slides: een kanaalkiezer onder de kop en per kanaal een
  monolabel "CH 01 · …". De inhoud staat in `content/grunge/` (nl uit het
  verslag, en uit de slides) en niet in `/beheer/inhoud`, omdat het vooral
  lijsten zijn; alleen de teksten van het instapblok en de voetlink wel.
  "Uit onze set" zoekt in de setlist uit de Band App naar nummers van bands
  die op de pagina staan (`songsFromPage` in `lib/grunge.ts`). De knop naar de
  Spotify-lijst verschijnt zodra `top12.spotify` een adres heeft. **Eén
  goedgekeurde uitzondering, alleen op deze pagina:** het geel uit de slides
  (`bg-geel`/`text-geel`, `--color-geel` in `globals.css`, dezelfde waarde als
  `--warning`) als vlakkleur naast rood, teal en crème, met donkere tekst
  erop. Elders op de site komt dat geel niet voor
- Alle publieke pagina's behalve de homepage — het omhulsel staat in
  `components/Page.tsx`, de pagina's zelf in `components/pages/`
- Het boekingsformulier (`components/BookingForm.tsx`)
- De nieuwsbriefstrip, de kaart en de uitgestelde embeds
- Het besloten deel
- Laad-, fout- en lege staten

Twee dingen zijn in de kop bijgekomen die niet ontworpen zijn: Muziek en Video.
Ze verschijnen pas vanaf `lg:`, zodat de kop op tablet precies de drie items
breed blijft die het ontwerp tekent.

Het mobiele menupaneel was in v1 geëxtrapoleerd en is in v2 ontworpen; het staat
niet meer in deze lijst. De beweging op de andere pagina's is wat v2 "gewone
scroll-entrees" noemt: dezelfde kop met masker en lijn als op de homepage, en
secties die opkomen.

## Wat er over de inhoud bekend is

Deze punten wijken af van wat de handover-documenten zeggen, omdat de echte data
in de Band App iets anders bleek:

- **De eerste show is Loburg op 10 november 2026**, niet Doornroosje in Nijmegen.
  Dat laatste stond in de briefing en in het ontwerp, maar staat niet in de agenda.
- **De bezetting staat in de Band App en verandert.** Het ontwerp zei "Drie man";
  dat klopte al niet toen de site gebouwd werd, en inmiddels is het aantal weer
  anders. Noem daarom nergens een aantal — niet in de copy, niet in een
  opmerking, niet hier. Wie er speelt komt uit `/api/public` en wordt op geen
  enkele plek overgeschreven.
- **Het is een coverband**: de setlist is werk van anderen. Ook die staat in de
  Band App en groeit, dus ook daar geen aantal noemen. Er staat nergens
  "releaseshow"; de statuswaarde `release` bestaat wel in het model maar wordt
  niet gebruikt.
- Bandbio, bandlogo en fotografie ontbreken nog. De fotosectie toont zolang de
  benoemde placeholders uit het ontwerp.

## Wat er nog ingesteld moet worden

Deze dingen werken zonder, maar beter mét. Zolang ze ontbreken logt de site een
waarschuwing en gaat hij door — een aanvraag hoort nooit te stranden omdat een
sleutel ontbreekt.

| Variabele | Waarvoor |
| --- | --- |
| `DATABASE_URL` | eigen Neon-database voor boekingen en nieuwsbriefabonnees; zonder deze worden aanvragen alleen doorgestuurd |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` | captcha op het boekingsformulier; zonder deze blijft alleen de honeypot over |
| `BAND_APP_RIDER_URL` | de deelbare riderlink uit de Band App, voor de boekingspagina |
| `RESEND_API_KEY` | bevestigingsmail aan de afzender en de dubbele opt-in van de nieuwsbrief |
| `SITE_URL` | het volledige adres voor links in die mails; standaard `https://www.staticline.nl` |
| `PORTAL_SECRET` | ondertekent het sessiekoekje van `/beheer`; minimaal 32 tekens |
| `PORTAL_ADMINS` + `PORTAL_MEMBERS` | kommalijsten met wie er altijd in het besloten deel mag. Anderen geef je toegang in `/beheer/toegang` (tabel `portal_users`, zie `lib/portal/users.ts`); wie in Vercel staat is daar niet aan te passen, zodat er altijd een beheerder overblijft |
| `BLOB_READ_WRITE_TOKEN` | de Vercel Blob-opslag voor de foto's; Vercel zet deze zelf zodra je een Blob-store koppelt |
| `SITE_API_TOKEN` | schrijven naar de Band App vanuit `/beheer/bandapp`; dezelfde waarde moet bij béíde Vercel-projecten staan |
| `ANTHROPIC_API_KEY` | de teksten uit de Band App naar het Engels vertalen in `/beheer/vertalingen`, en de herschrijfmodule op `/beheer/tov`; zonder deze kan het vertalen nog met de hand |
| `TOV_MODEL` | optioneel; welk model de herschrijfmodule gebruikt, standaard `claude-opus-5` |
| `CRON_SECRET` | de sleutel waarmee Vercel de ochtendronde van de nieuwsbrief aanroept; zonder deze draait de ronde niet |
| `INSTAGRAM_FEED_URL` | de laatste posts onder de shows op de homepage, via een JSON-feed bij Behold (`https://feeds.behold.so/…`). Geen Facebook-account nodig, en daarom de eerste keus; wint van de sleutel hieronder. Om de drie uur opgehaald, binnen de 1.200 per maand van het gratis abonnement |
| `INSTAGRAM_ACCESS_TOKEN` | hetzelfde, rechtstreeks bij Instagram; zonder deze of de feed staat daar alleen de link naar het profiel. Vraagt een app bij Meta, en dus een Facebook-account dat Meta vertrouwt: daar liep het op vast. De site vernieuwt de sleutel elke week zelf (`/api/cron/instagram`) en bewaart hem in `site_content` |

De eerste vijf zijn optioneel: ontbreken ze, dan logt de site een waarschuwing en
gaat hij door. De laatste drie werken omgekeerd. Een inlogcontrole zonder sleutel
hoort dicht te blijven, niet open te vallen — zonder `PORTAL_SECRET` of zonder
adressen komt er niemand in `/beheer`.

Waar je die waarden vandaan haalt en wat elke keuze betekent, staat stap voor stap
in **`docs/07-instellen.md`**.

De eigen database is twee tabellen in `db/schema.sql`, aangemaakt met
`npm run db:setup`. Geen migratieframework: twee tabellen die zelden veranderen
hebben geen gereedschap nodig dat zelf onderhoud vraagt.

**Elke tekst van de site is aan te passen in `/beheer/inhoud`.** De sleutellijst
wordt afgeleid uit `content/nl.ts` zelf — het puntpad van een tekst is zijn
sleutel, en een tekst die erbij komt staat er vanzelf bij. Zie
`lib/copy-paths.ts` en `lib/portal/copy-keys.ts`. Publieke componenten lezen
daarom `getSiteCopy(locale)` en niet `getCopy(locale)`: die eerste legt de
database over de code heen. Alleen `meta` blijft buiten schot, omdat die bij het
bouwen wordt vastgelegd.

Inhoud die nog ontbreekt heeft twee plekken, in deze volgorde: de database via
`/beheer/inhoud`, en anders `content/media.ts` en `content/nl.ts` in de code.
`lib/site-content.ts` legt die laag eroverheen — staat er iets in de database, dan
wint dat; staat er niets, dan blijft wat er in de code staat. Daardoor kan het
beheerscherm nooit een pagina leeg of stuk maken, en werkt alles ook zonder die
tabellen.

De Band App kent één taal. De bandbio en de tekst per lid staan daar in het
Nederlands; de Engelse versie ervan staat in de database van déze site, gemaakt in
`/beheer/vertalingen`. Bewust niet als extra kolom daar: de band leest in de app
geen Engels, en dit is pagina-inhoud. Bij elke vertaling staat een hash van de
Nederlandse brontekst. Wijzigt het origineel, dan geldt de vertaling als verouderd
en toont de site het Nederlands — liever een Nederlandse zin op een Engelse pagina
dan een Engelse zin die iets anders beweert.

De tone of voice staat in `content/tone-of-voice.md`, met een versienummer, en
de lengtelimieten en de blocklist in `content/tov-config.json`. Allebei los van de
code, zodat de toon bij te stellen is zonder dat er iemand aan de module hoeft te
komen; het markdownbestand staat daarom in `outputFileTracingIncludes`. Staat er
een eigen versie in de database, dan wint die. `/beheer/tov` is open voor elk
bandlid en niet alleen de beheerder, en `/api/tov` doet hetzelfde voor de pagina
in de Band App — één implementatie, zodat de blocklist en de checklist niet uit
de pas kunnen lopen met de tone of voice.

**Een nieuwe show gaat vanzelf naar de nieuwsbrief.** Elke ochtend om 08:00 UTC
roept Vercel `/api/cron/nieuwsbrief` aan (`crons` in `vercel.json`, met
`CRON_SECRET`). Die vergelijkt de komende shows uit de Band App met de tabel
`newsletter_announcements` en mailt elke show die daar nog niet in staat één keer
naar de bevestigde abonnees, ieder in zijn eigen taal, met een eigen afmeldlink en
de kop `List-Unsubscribe` voor afmelden met één klik. Zie `lib/announce.ts`.

- Een ronde op een vast moment en niet bij het opslaan: shows komen binnen via de
  Band App én via `/beheer/bandapp`, en wie 's avonds een typfout maakt, heeft
  tot de ochtend om hem in `/beheer/nieuwsbrief` over te slaan of te verbeteren.
  Daar staat ook wat er meegaat, met knoppen voor een voorbeeld naar jezelf, nu
  versturen en overslaan, en de schakelaar om het automatisch versturen uit te
  zetten.
- De eerste ronde verstuurt niets: wat er dan al staat, gaat de tabel in als
  `baseline`. Een show gaat nooit twee keer weg — de rij wordt vóór het
  versturen geclaimd.
- Afmelden gaat alleen met een POST (de knop op `/nieuwsbrief/afmelden`, of het
  mailprogramma), nooit door een link te openen: mailscanners openen elke link.

**Ander nieuws gaat via dezelfde route**, maar alleen naar wie dat wil.
Nieuwsbrieven worden geschreven in `/beheer/nieuwsbrief/schrijven` (concept,
voorbeeld naar jezelf, inplannen voor een ochtendronde, of meteen versturen) en
staan in `newsletter_issues`. `lib/list-mail.ts` is de ene plek waar alles wat
naar de lijst gaat langskomt — de showmail en de nieuwsbrief — met dezelfde
selectie, afmeldlink, koppen en batchverzending. Zet daar geen tweede route
naast.

- Wie zich aanmeldde onder "een mail als er een show bij komt, niet vaker",
  krijgt geen nieuws: `wants_news` staat standaard uit. Aanzetten kan met het
  vinkje in de aanmeldstrook, of op de pagina achter de link onder elke mail.
- Het vinkje gaat pas in na de klik op de bevestigingslink (`news_request`):
  anders kan iedereen met jouw adres je nieuws aanzetten.
- Een bevestigd adres houdt zijn sleutel, ook bij opnieuw aanmelden. Die sleutel
  zit in de afmeldlink van elke mail die al verstuurd is.
- Mail aan de lijst is opgemaakt in de stijl van de site (`lib/list-mail-html.ts`):
  donker, wordmark bovenaan, bij een show de rode balk met de ticketknop erin,
  radius 0 en geen schaduwen. Tabellen en inline stijlen, omdat Outlook en Gmail
  niets anders betrouwbaar tonen, en altijd met de platte tekst ernaast. De
  bevestigingsmails na een boeking of aanmelding blijven bewust sober
  (`lib/mail-html.ts`).

Foto's gaan naar Vercel Blob. De browser uploadt daar rechtstreeks heen en deze
site geeft er alleen een kortlopende sleutel voor af — een serverloze functie op
Vercel neemt hooguit 4,5 MB aan verzoek aan, en daar zit een persfoto zo
overheen. `next.config.ts` staat alleen die ene host toe bij `images`; verruim die
lijst niet, dan wordt deze site een gratis afbeeldingsproxy.

Foto's kunnen ook vanuit de Band App (`/website-fotos` daar): elk lid voegt toe,
alleen een beheerder haalt weg. De app praat met `/api/fotos` en
`/api/fotos/upload` hier, met `SITE_API_TOKEN`, en verkleint de foto vooraf op
de telefoon (2400px, zonder locatiegegevens). Toevoegen en weghalen gaan voor
beheer en app door dezelfde functies in `lib/portal/photos.ts`, met dezelfde
regels uit `lib/portal/upload-rules.ts`.

Het bijschrift van een foto is wat er op de site bij staat, meestal plaats en
datum. Dat is achteraf aan te passen in `/beheer/inhoud` (per foto
"Aanpassen", samen met de beschrijving), via `updateSitePhoto`, en in de Band
App (`{ action: "update" }` op `/api/fotos`; daar mag elk lid het). Alleen tekst:
het bestand en de volgorde blijven, en een video is langs die weg niet te
wijzigen.

## Voor wie dit is

Harm is de beheerder en degene die dit laat bouwen. Hij werkt in functioneel
beheer en maakt Next.js-projecten naast zijn werk, maar is geen beroepsontwikkelaar
— leg architectuurafwegingen uit in plaats van ze te veronderstellen, en kies de
pragmatische optie met minder beheerlast boven de slimme.
