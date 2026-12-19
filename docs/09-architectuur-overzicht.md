# 09 — Architectuuroverzicht: website en Band App

Hoe de website en de Band App nu in elkaar zitten: welke gegevens waar staan,
waar ze te zien zijn, waar je ze bewerkt, en hoe het door de hele oplossing
loopt. Stand van 19 december 2026.

`02-architecture.md` is de oorspronkelijke briefing uit het overdrachtspakket en
blijft staan voor de geschiedenis; dit document beschrijft wat er nu is. Werk het
bij als er een koppeling, tabel of route bijkomt.

## In het kort

- **De Band App is de bron** voor alles wat de band zelf bijhoudt: agenda,
  leden, nummers, zalen, geld, chat.
- **De website toont daar een veilig deel van**, en bewaart alleen wat bij de
  website hoort: boekingsaanvragen, nieuwsbrief, pagina-inhoud, foto's en
  vertalingen.
- **Ze praten via HTTP**, nooit via elkaars database. Alles wat schrijft of
  besloten gegevens ophaalt, gaat met één gedeelde sleutel: `SITE_API_TOKEN`.
- **Drie databases** (Neon): de website, de Band App van Static Line, en de Band
  App van Rail Feeders.

| | Website | Band App Static Line | Band App Rail Feeders |
| --- | --- | --- | --- |
| Adres | staticline.nl | static-line-bandapp.vercel.app | eigen Vercel-project |
| Repo | `harmgiezen149-maker/staticline` | `harmgiezen149-maker/band-app` | zelfde repo als Static Line |
| Database | eigen Neon | eigen Neon (42 tabellen, Prisma) | eigen Neon |
| Websitefuncties | — | aan | uit (`lib/brands.mjs`) |

## De plaat

```mermaid
flowchart LR
  BZ["Bezoekers<br/>fans, zalen, organisatoren"]
  SC["Scherm in de zaal"]
  BL["Bandleden"]

  subgraph Website["Website · staticline.nl"]
    direction TB
    PUB["Publieke pagina's<br/>/ en /en"]
    SCR["/scherm"]
    BEH["/beheer"]
    SDB[("Site-database<br/>aanvragen · abonnees · inhoud")]
  end

  subgraph App["Band App"]
    direction TB
    APP["Band App<br/>agenda · nummers · zalen · geld · chat"]
    ADB[("App-database")]
    RF[("Rail Feeders<br/>zelfde code, eigen database")]
  end

  BZ --> PUB
  SC --> SCR
  BL -- inlogmail --> BEH
  BL -- wachtwoord --> APP

  PUB --- SDB
  BEH --- SDB
  APP --- ADB

  PUB -- "/api/public (open)" --> APP
  PUB -- "/api/booking (open)" --> APP
  SCR -- "/api/public/live (open)" --> APP
  BEH -- "/api/site 🔑" --> APP
  APP -- "foto's, scherm, tov,<br/>abonnees, aanvragen 🔑" --> BEH
```

🔑 = met `SITE_API_TOKEN`. Zonder die sleutel blijven die routes dicht. Open zijn
alleen `/api/public`, `/api/public/live` en het boekingsformulier
(`/api/booking`, met een limiet per afzender).

**Diensten:** Vercel Blob (foto's, pdf's, audio — site en app elk een eigen
store), Resend (mail van de site), Gmail SMTP (mail van de app), Turnstile
(captcha op /boeken), Instagram via Behold (posts op home), Web push (meldingen
in de app), Anthropic (vertalen en de herschrijfmodule), Spotify (playlists en
hoezen), songbpm (tempo opzoeken), YouTube (video's op de site), agenda-apps
(ICS-abonnement van de app), GitHub en Vercel (code en uitrol).

## Waar staat wat

**App** = Band App, **Site** = website, **Blob** = bestandenopslag van Vercel.

### De band

| Gegevens | Opgeslagen | Zichtbaar | Bewerkbaar |
| --- | --- | --- | --- |
| Bandinfo: naam, bio, logo | App · `Band` | App · Site /band en home (via `/api/public`) | App · Site /beheer/bandapp (via `/api/site`, `band.update`) |
| Engelse bio en ledenteksten | Site · `site_content` (`tr:…`), met een hash van de Nederlandse tekst | Site /en; bij een gewijzigd origineel valt hij terug op Nederlands | Site /beheer/vertalingen (Anthropic of met de hand) |
| Leden: naam, rol, instrument, bio, foto | App · `Member` | App · Site /band (alleen leden met bevestigd e-mailadres, zonder mail en telefoon) | App: eigen profiel, beheerder |
| Inloggegevens leden | App · `Member` (wachtwoord-hash), uitnodigingslink in `Band` | nergens | App: uitnodigen, herstelmail |

### Agenda en optreden

| Gegevens | Opgeslagen | Zichtbaar | Bewerkbaar |
| --- | --- | --- | --- |
| Gigs, repetities, overig | App · `Event` (`startsAt` is leidend, `mon`/`day`/`time` afgeleid) | App: agenda, home, agenda-abonnement · Site: /agenda, home, looptekst, scherm (alleen gigs, alleen publieke velden) | App · Site /beheer/bandapp (`gig.create`/`update`/`delete`) |
| Websitevelden van een gig: zaal, plaats, status, ticketlink, regel, kaartspeld | App · `Event` (`venue`, `city`, `publicStatus`, `ticketUrl`, `publicNote`, `lat`/`lng`) | Site: /agenda, home, showmail | App: gig bewerken → Op de website · Site /beheer/bandapp |
| RSVP, beschikbaarheid, afwezigheid, stemmen | App · `Rsvp`, `Availability`, `Absence`, `PollOption`/`PollVote` | App | App, ieder voor zichzelf |
| Wie neemt wat mee | App · `GearItem` | App: gig | App |
| Herinneringen | App · `Event.remindedAt` | pushmelding | App: porknop; automatisch om 08:00 UTC |

### Zalen en contacten

| Gegevens | Opgeslagen | Zichtbaar | Bewerkbaar |
| --- | --- | --- | --- |
| Zalenlijst: contact voor bands, telefoon, adres, website, mogelijkheden, vergoeding en techniek, let op, soort contact | App · `Venue` | App: Zalen, kaart op home · Excel-export | App: Zalen, ✎ · Excel-import |
| Logboek per zaal: gemaild, gebeld, ingepland | App · `VenueLog`; de stand volgt uit logboek plus agenda | App: Zalen | App: Zalen |
| Koppeling gig ↔ zaal | App · `Event.venueId` (of op naam) | App: gig, Zalen | App: zaalveld van de gig, of "Gig hier plannen" |
| Adresboek | App · `Contact`; een gig en een zaal verwijzen ernaar | App: Contacten, gig, zaal | App: Contacten |

### Muziek

| Gegevens | Opgeslagen | Zichtbaar | Bewerkbaar |
| --- | --- | --- | --- |
| Nummers, toon, tempo, akkoorden, teksten | App · `Song`, `SongNote` | App: Songs, podiumweergave | App |
| Setlist, secties, losse setlists | App · `SetlistSection`/`SetlistEntry`, `Setlist`/`SetlistSong`, `EventSong` | App · Site /grunge "Uit onze set" (alleen openbare secties, via `/api/public`) | App |
| Wie kent het al | App · `SongSkill` (0 nog leren, 1 bijna, 2 zit) en `Band.setReadyMin` | App: dashboards en nummer | App: ieder zijn eigen kolom |
| Bladmuziek, opnames, drums, songwriting | App · `SheetMusic`, `Recording`, `Drum…`, `SongIdea…` · Blob | App | App |
| Podiumweergave: wat nu speelt | App · `StageLive` | App: podiumweergave · Site /scherm "Nu speelt" (titel, artiest, hoes) | App: wie de podiumweergave bedient |
| Rider, stageplan, inputs, monitors, documenten | App · `Rider`, `StageInput`, `MonitorSend`, `BandDoc` · Blob | App · deelbare riderlink · Site /boeken linkt ernaar (`BAND_APP_RIDER_URL`) | App |

### Band intern

| Gegevens | Opgeslagen | Zichtbaar | Bewerkbaar |
| --- | --- | --- | --- |
| Geld: uitgaven, inkomsten, bandkas | App · `Transaction` | App (nooit op de site) | App |
| Chat en pushmeldingen | App · `Message`, `PushSub` | App | App |
| Feedback over de app | App · `Feedback` | App | App |

### Boekingen en nieuwsbrief

| Gegevens | Opgeslagen | Zichtbaar | Bewerkbaar |
| --- | --- | --- | --- |
| Boekingsaanvraag | Site · `booking_submissions` (alle elf velden, het archief) · App · `BookingRequest` (zes velden) | App: Aanvragen, met push · Site /beheer/boekingen | Status: de app is leidend; de site schrijft eerst naar de app en spiegelt (`lib/portal/booking-sync.ts`) |
| Nieuwsbriefabonnees | Site · `newsletter_subscribers` (dubbele opt-in, taal, wil nieuws) | Site /beheer/nieuwsbrief · App: Nieuwsbrief (via `/api/abonnees`) | Aan- en afmelden op de site; beheer op de site |
| Showmails en nieuwsbrieven | Site · `newsletter_announcements`, `newsletter_issues` | mail aan de abonnees (Resend) | Site /beheer/nieuwsbrief en /beheer/nieuwsbrief/schrijven |

### Website-inhoud

| Gegevens | Opgeslagen | Zichtbaar | Bewerkbaar |
| --- | --- | --- | --- |
| Alle teksten van de site | Site: code (`content/nl.ts`, `en.ts`), eventueel met een versie in `site_content` eroverheen | Site | Site /beheer/inhoud |
| Foto's op de site | Site · `site_media` · Blob (van de site) | Site: /fotos, home, scherm | Site /beheer/inhoud · App: Website-foto's (via `/api/fotos`) |
| Video's, Spotify, sociale links, hero-beeld | Site · `site_content`, `site_media` | Site: /video, /muziek, voettekst, home | Site /beheer/inhoud |
| Ontwerp: klassiek of microduck | Site · `site_content` (`ontwerp`) | hele publieke site | Site /beheer/ontwerp |
| Scherm in de zaal | Site · `site_content` (`scherm`, één JSON) | Site /scherm | Site /beheer/scherm · App 📺 in de podiumweergave (via `/api/scherm/bediening`) |
| Instagram-posts | Behold-feed of Instagram; de sleutel in `site_content` | Site: home | Vercel-instelling |
| Tone of voice | Site: `content/tone-of-voice.md` en `tov-config.json`, eventueel een versie in `site_content` | — | Site /beheer/tov · App /tov (via de site) |
| Grunge-pagina | Site: `content/grunge/` (code) | Site /grunge, instapblok op home | in de code; alleen het instapblok in /beheer/inhoud |
| Beheertoegang en logboek | Site · `portal_users`, `portal_login_tokens`, `portal_audit_log` | Site /beheer/toegang | Site /beheer/toegang |

**Tijden.** De Band App bewaart de kloktijd van de band als UTC-onderdelen,
zonder zomertijd: 20:00 is 20:00 in de zaal. Beide kanten rekenen daarom met UTC.
Wie een datum omzet met `Europe/Amsterdam`, zet elke show een uur verkeerd.

## Hoe het door de oplossing loopt

### Een nieuwe show

1. Een bandlid zet een gig in de app, of de beheerder doet het in
   /beheer/bandapp op de site. De site stuurt dan alleen wat er is ingevuld naar
   `/api/site`; de app rekent datum, dag en tijd zelf uit.
2. In het gig-formulier vult de band de websitevelden in: zaal, plaats, status,
   ticketlink. Kies je de zaal uit de zalenlijst, dan komen plaats, contact en
   adres mee.
3. De site leest de agenda via `/api/public`: alleen gigs, alleen de publieke
   velden. Adres, gage en contact blijven in de app.
4. De show staat op /agenda, op home en in de looptekst; leden zien hem ook in
   hun agenda-app via het abonnement.
5. De volgende ochtend om 08:00 UTC mailt de site de show één keer naar de
   abonnees. Tot dan kan hij in /beheer/nieuwsbrief overgeslagen of aangepast
   worden.

### Een boekingsaanvraag

1. Iemand vult /boeken in. Turnstile en een verborgen veld houden bots tegen.
2. De site bewaart alle elf velden in `booking_submissions`: dat is het archief.
3. De site stuurt zes velden door naar `/api/booking` van de app, en bewaart het
   id dat terugkomt (`band_app_id`).
4. De band krijgt een pushmelding en ziet de aanvraag in de app onder Aanvragen;
   de app haalt de overige velden zo nodig op bij de site (`/api/aanvragen`).
5. De status (nieuw, gezien, geboekt, afgewezen) is in de app leidend.
   /beheer/boekingen haalt hem eerst op en schrijft een wijziging eerst naar de
   app.
6. Wordt het een gig, dan maakt de app er met één knop een agenda-item van,
   gekoppeld aan de aanvraag.

### Een foto op de website

1. Een lid kiest in de app Website-foto's een foto; de telefoon verkleint hem tot
   2400 px en haalt de locatiegegevens eruit.
2. De app vraagt de site om een uploadsleutel (`/api/fotos/upload`); de foto gaat
   rechtstreeks naar de Blob-opslag van de site.
3. De site zet hem in `site_media`; hij staat op /fotos en kan ook op het scherm
   verschijnen.
4. Bijschrift en beschrijving zijn later aan te passen, in /beheer/inhoud en in
   de app. Weghalen mag alleen een beheerder.

### Het scherm tijdens een optreden

1. Een tv of beamer opent staticline.nl/scherm; die speelt de lus met teksten,
   wordmark en foto's.
2. Elke tien seconden haalt het scherm de instelling op. Vanaf het podium stuurt
   de app (📺) wijzigingen via de site: wachtstand, looptekst, door naar het
   volgende beeld.
3. Bedient iemand de podiumweergave, dan zet de app het nummer in `StageLive`.
   Het scherm vraagt dat op via `/api/scherm/nu` → `/api/public/live` en toont
   titel, artiest en hoes.
4. Stopt de bediening twintig seconden, dan gaat een scherm in wachtstand terug
   naar ruis.

### Van zalenlijst naar gig

1. De lijst komt binnen via "Zalen importeren" (Excel of CSV) of plakken;
   bestaande zalen worden alleen aangevuld.
2. Bij elke zaal vink je gemaild, gebeld of ingepland aan; dat komt in het
   logboek, met wie het deed.
3. "Gig hier plannen" of het zaalveld in de agenda koppelt een gig aan de zaal.
   De zaal staat daarna vanzelf op ingepland.
4. Zaalnaam en plaats van de gig gaan via `/api/public` naar de website; de rest
   van de zaalgegevens blijft in de app.
5. "Exporteren naar Excel" geeft de hele lijst met stand en data; wat je daarin
   aanvult, kan weer terug.

### Hoe klaar is de set

1. Ieder lid geeft per nummer aan: nog leren, bijna, zit — in het nummer of in de
   tabel "Alles per nummer".
2. De app rekent per nummer uit of het set-klaar is: iedereen minstens bijna en
   minstens drie keer zit (instelbaar door de beheerder).
3. Op home staat de score; de dashboards tonen huiswerk per lid, wat samen
   geoefend moet worden en welke nummers set-klaar zijn.
4. Van de set-klare nummers maak je met één knop een setlist, die je aan een gig
   kunt meegeven.

## Wie mag wat

**Band App**

- Leden loggen in met e-mail en wachtwoord; het sessiekoekje staat op het
  app-domein (`AUTH_SECRET`).
- Nieuwe leden komen binnen via een uitnodigingslink; wachtwoord vergeten gaat
  via een herstelmail.
- Een lid met beheerdersrechten mag meer: agenda-items bewerken en verwijderen,
  de set-klaar-norm, bandinstellingen. Gewone leden vullen hun eigen stand,
  beschikbaarheid, RSVP en profiel in.
- Iedereen mag zalen toevoegen, bijwerken, importeren en exporteren, en foto's
  voor de website toevoegen; website-foto's weghalen is voor een beheerder.

**Website /beheer**

- Inloggen met een link per mail (Resend), geen wachtwoord. Het koekje is
  getekend met `PORTAL_SECRET`.
- Vaste toegang via `PORTAL_ADMINS` en `PORTAL_MEMBERS` in Vercel; extra mensen in
  /beheer/toegang (tabel `portal_users`). Wie in Vercel staat, is daar niet weg te
  halen, zodat er altijd een beheerder overblijft.
- Ontbreekt de sleutel of staat er niemand in, dan blijft /beheer dicht.
- Wijzigingen worden gelogd in `portal_audit_log`.
- /beheer/tov is open voor elk bandlid.

**Open voor iedereen**

- De publieke site, in het Nederlands op `/` en in het Engels op `/en`.
- `/api/public` van de app: alleen veilige velden (geen mail, telefoon, adres,
  gage, geld of chat).
- De riderlink en het agenda-abonnement van de app: open, maar met een geheim
  stuk in het adres.
- /scherm: openbaar maar niet gelinkt en `noindex`.

## Wat vanzelf gebeurt

| Wanneer | Waar | Wat |
| --- | --- | --- |
| Elke dag 08:00 UTC | Site `/api/cron/nieuwsbrief` | Mailt elke nieuwe show één keer naar de bevestigde abonnees, ieder in zijn taal; ingeplande nieuwsbrieven gaan in dezelfde ronde. |
| Elke dag 08:00 UTC | App `/api/cron/reminders` | Pushmeldingen voor komende gigs en repetities, met een extra zin voor wie nog niet liet weten of hij komt. Eén per item; de porknop stuurt er los een. |
| Elke maandag 07:00 UTC | Site `/api/cron/instagram` | Vernieuwt de Instagram-sleutel, als die route gebruikt wordt. Met de Behold-feed is dit niet nodig. |
| Elke tien seconden | Draaiend /scherm | Haalt de scherminstelling op, en via de app het nummer dat nu speelt. |
| Bij elke push naar `main` | GitHub → Vercel | Bouwt en rolt uit; bij de app draait de build `prisma db push` tegen beide productiedatabases. |

Alle drie de crons vragen `CRON_SECRET`; zonder die sleutel doen ze niets.

## Diensten en sleutels

**Website** (Vercel-project `staticline`): `DATABASE_URL`, `SITE_API_TOKEN`
(zelfde waarde als bij de app), `PORTAL_SECRET`, `PORTAL_ADMINS`,
`PORTAL_MEMBERS`, `RESEND_API_KEY`, `MAIL_FROM`, `SITE_URL`,
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`,
`BLOB_READ_WRITE_TOKEN`, `ANTHROPIC_API_KEY` (en optioneel `TOV_MODEL`),
`INSTAGRAM_FEED_URL` of `INSTAGRAM_ACCESS_TOKEN`, `BAND_APP_RIDER_URL`,
`CRON_SECRET`. Stap voor stap in `07-instellen.md`.

**Band App** (per project): `DATABASE_URL`, `AUTH_SECRET`,
`NEXT_PUBLIC_BAND_KEY` (`staticline` of `railfeeders`: naam, thema en welke
functies aan staan), `SITE_API_TOKEN`, `SITE_URL`, `SMTP_USER` + `SMTP_PASS`
(Gmail), `SPOTIFY_CLIENT_ID`/`SECRET`, `SONGBPM_API_KEY`,
`BLOB_READ_WRITE_TOKEN`, `CRON_SECRET`. De sleutels voor pushmeldingen (VAPID)
maakt de app zelf aan en bewaart hij in de database.

**Zonder sleutel:** optionele diensten vallen stil terug (geen mail, geen
captcha maar wel de honeypot, geen vertaling); een boekingsaanvraag strandt nooit
op een ontbrekende sleutel. Beveiligende sleutels werken omgekeerd: zonder
`PORTAL_SECRET`, `SITE_API_TOKEN` of `CRON_SECRET` blijft de deur dicht.

## Van code naar live

**Website — repo staticline**

1. Werk gebeurt op een eigen tak; die wordt gepusht maar niet gebouwd
   (`git.deploymentEnabled` in `vercel.json`), om opslag te sparen.
2. Pas na een expliciete "push naar main" gaat het naar `main`.
3. Vercel bouwt `main` en zet het live op staticline.nl. `"framework": "nextjs"`
   staat vast in `vercel.json`.
4. De site-database heeft geen migratietool: de tabellen staan in
   `db/schema.sql` en worden aangemaakt met `npm run db:setup`.

**Band App — repo band-app**

1. Elke wijziging via een eigen tak en een pull request; Vercel bouwt daar een
   preview van, voor beide projecten.
2. Database-wijzigingen alleen aanvullend: nieuwe kolommen met een
   standaardwaarde, nooit hernoemen of verwijderen. `npm run check:schema`
   controleert dat.
3. Samenvoegen naar `main` rolt Static Line én Rail Feeders tegelijk uit.
4. De build draait `prisma db push` tegen elke productiedatabase, zonder
   `--accept-data-loss`: een wijziging die data zou wissen laat de build stoppen
   in plaats van data te verliezen.

## Spelregels die alles bij elkaar houden

- **De app is de bron.** Wat de band zelf bijhoudt, staat in de app. De site
  toont het en schrijft er alleen via `/api/site` in; de app rekent de afgeleide
  velden zelf uit. Nooit rechtstreeks in elkaars database.
- **De site bezit zijn eigen stukken.** Boekingsarchief, abonnees,
  nieuwsbrieven, pagina-inhoud, foto's en vertalingen staan in de site-database.
  De app praat daar alleen mee via de site.
- **Publiek is een keuze per veld.** `/api/public` geeft alleen velden die op een
  website mogen. Adres, gage, contact, geld en chat komen er nooit in; een gig
  heeft aparte websitevelden.
- **Eén plek per regel.** Tone of voice en blocklist staan alleen op de site; de
  app vraagt het daar op. Showmail en nieuwsbrief gaan allebei door
  `lib/list-mail.ts`.
- **Aanvullen, niet overschrijven.** Importeren in de zalenlijst vult alleen lege
  velden. Vertalingen vallen terug op Nederlands zodra het origineel verandert.
- **Dicht als een sleutel ontbreekt.** Elke route die iets kan wijzigen of
  versturen, blijft dicht zonder zijn sleutel. Alleen gemak valt stil terug.
- **Aantallen nooit in de tekst.** Bezetting en setlist veranderen; die komen
  altijd uit de app en staan nergens als getal in de copy.
- **Twee bands, één code.** Static Line en Rail Feeders draaien dezelfde app.
  Functies die met de website te maken hebben, staan voor Rail Feeders uit
  (`lib/brands.mjs`).

## Nog open

- Het opruimen van Rail Feeders in de code, zodra dat Vercel-project weg is.
