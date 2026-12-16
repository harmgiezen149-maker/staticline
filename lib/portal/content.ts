import "server-only";

import { unstable_cache } from "next/cache";

import { getDb } from "@/lib/db";

import { storageKey } from "./content-keys";

/**
 * De inhoud die via /beheer aan te passen is.
 *
 * Twee tabellen: `site_content` voor losse waarden (teksten per taal,
 * instellingen zonder taal) en `site_media` voor foto's en video's.
 *
 * Een ontbrekende of lege waarde betekent altijd: gebruik wat er in de code
 * staat. Daarom kan een leeggemaakt veld de site niet slopen, en werkt alles nog
 * steeds als deze tabellen er niet zijn.
 *
 * Over `unstable_cache`: dit wordt op elke publieke paginaweergave gelezen, en
 * zonder cache is dat een databaseaanroep per bezoeker. De documentatie wijst
 * naar `use cache` als opvolger, maar dat vraagt om Cache Components aan te
 * zetten voor de hele applicatie, en dat verandert hoe élke bestaande pagina
 * voorgerenderd wordt. Dat is een eigen besluit, geen bijvangst van een
 * beheerscherm. Zodra dat besluit genomen is, hoort dit mee over.
 */

export const CONTENT_TAG = "site-content";

export type ContentMap = Record<string, string>;

async function readContent(): Promise<ContentMap> {
  const sql = getDb();
  if (!sql) return {};

  try {
    const rows = (await sql`
      SELECT key, locale, value FROM site_content
    `) as { key: string; locale: string; value: string }[];

    return Object.fromEntries(
      rows
        .filter((row) => row.value.trim() !== "")
        .map((row) => [storageKey(row.key, row.locale), row.value]),
    );
  } catch (error) {
    // Ook als de tabel nog niet bestaat. De site hoort te blijven staan met de
    // teksten uit de code.
    console.error("[inhoud] site_content niet gelezen:", error);
    return {};
  }
}

export const loadContent = unstable_cache(readContent, ["site-content"], {
  tags: [CONTENT_TAG],
});

/**
 * Zonder cache, voor lezen-en-meteen-schrijven: twee snelle wijzigingen na
 * elkaar (de snelbediening van het scherm) mogen niet op een oude stand
 * voortbouwen en de eerste ongedaan maken.
 */
export const loadContentFresh = readContent;

export type MediaRow = {
  id: number;
  kind: string;
  url: string;
  alt: string;
  caption: string;
  sort_order: number;
};

/**
 * Foto's staan nieuwste eerst, video's in de volgorde waarin ze erbij kwamen.
 *
 * Op verzoek van de band: wie een foto toevoegt, wil hem bovenaan zien en niet
 * onderaan de galerij. Een nieuwe rij krijgt de hoogste `sort_order` (zie
 * addMedia), dus aflopend sorteren zet hem vooraan. Dat gebeurt hier, in de
 * query, omdat elke lijst hierdoorheen komt — de homepage, /fotos, het scherm,
 * /beheer/inhoud en de Band App — en ze zo niet uit de pas kunnen lopen.
 */
async function readMedia(): Promise<MediaRow[]> {
  const sql = getDb();
  if (!sql) return [];

  try {
    const rows = (await sql`
      SELECT id, kind, url, alt, caption, sort_order
      FROM site_media
      ORDER BY
        kind,
        CASE WHEN kind = 'photo' THEN -sort_order ELSE sort_order END,
        CASE WHEN kind = 'photo' THEN -id ELSE id END
    `) as MediaRow[];
    return rows;
  } catch (error) {
    console.error("[inhoud] site_media niet gelezen:", error);
    return [];
  }
}

export const loadMedia = unstable_cache(readMedia, ["site-media"], {
  tags: [CONTENT_TAG],
});

/** Zonder cache: voor een lijst die meteen na een wijziging weer gelezen wordt. */
export const loadMediaFresh = readMedia;

/**
 * Waarden opslaan.
 *
 * Een lege waarde wordt bewaard als lege rij en niet verwijderd. Zo is er
 * verschil tussen "hier is nooit iets ingevuld" en "dit is bewust leeggemaakt",
 * en bij het lezen valt allebei terug op de tekst uit de code.
 */
export async function saveContent(
  entries: { key: string; locale: string; value: string }[],
  actor: string,
): Promise<boolean> {
  const sql = getDb();
  if (!sql) return false;

  if (entries.length === 0) return true;

  try {
    /**
     * Alles in één opdracht.
     *
     * Hier stond een lus met een aanroep per veld. Dat was prima toen het er drie
     * waren; sinds élke tekst van de site aan te passen is, kunnen het er
     * tientallen tegelijk zijn, en dan is dit tientallen keren heen en weer naar
     * Neon — seconden wachten op een opslaanknop.
     *
     * De plaatshouders worden geteld en niet samengeplakt: `$1, $2, $3` met de
     * waarden er los naast, zodat een apostrof in een tekst een apostrof blijft
     * en geen SQL.
     */
    const values = entries
      .map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3}, $${entries.length * 3 + 1})`)
      .join(", ");

    await sql.query(
      `INSERT INTO site_content (key, locale, value, updated_by)
       VALUES ${values}
       ON CONFLICT (key, locale) DO UPDATE
       SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
      [...entries.flatMap((e) => [e.key, e.locale, e.value]), actor],
    );
    return true;
  } catch (error) {
    console.error("[inhoud] niet opgeslagen:", error);
    return false;
  }
}

/** Een video of foto toevoegen, onderaan de lijst. */
export async function addMedia(
  row: { kind: string; url: string; alt: string; caption: string },
  actor: string,
): Promise<boolean> {
  const sql = getDb();
  if (!sql) return false;

  try {
    await sql`
      INSERT INTO site_media (kind, url, alt, caption, sort_order, updated_by)
      VALUES (
        ${row.kind}, ${row.url}, ${row.alt}, ${row.caption},
        COALESCE((SELECT max(sort_order) + 1 FROM site_media WHERE kind = ${row.kind}), 0),
        ${actor}
      )
    `;
    return true;
  } catch (error) {
    console.error("[inhoud] media niet toegevoegd:", error);
    return false;
  }
}

/**
 * De beschrijving en het bijschrift van een foto aanpassen. Het bestand, de
 * soort en de volgorde blijven zoals ze zijn.
 */
export async function updateMediaText(
  id: number,
  text: { alt: string; caption: string },
  actor: string,
): Promise<boolean> {
  const sql = getDb();
  if (!sql) return false;

  try {
    const rows = (await sql`
      UPDATE site_media
      SET alt = ${text.alt}, caption = ${text.caption}, updated_by = ${actor}
      WHERE id = ${id} AND kind = 'photo'
      RETURNING id
    `) as { id: number }[];
    return rows.length === 1;
  } catch (error) {
    console.error("[inhoud] foto niet aangepast:", error);
    return false;
  }
}

/**
 * Een rij verwijderen en teruggeven wat er stond.
 *
 * Wat er stond is nodig om bij een foto ook het bestand uit de Blob-opslag te
 * halen. Na het verwijderen is die informatie weg, dus hij komt hier mee terug.
 */
export async function removeMedia(
  id: number,
): Promise<{ kind: string; url: string } | null> {
  const sql = getDb();
  if (!sql) return null;

  try {
    const rows = (await sql`
      DELETE FROM site_media WHERE id = ${id} RETURNING kind, url
    `) as { kind: string; url: string }[];
    return rows[0] ?? null;
  } catch (error) {
    console.error("[inhoud] media niet verwijderd:", error);
    return null;
  }
}
