// CC-C5 — Vercel Routing Middleware: Link-Vorschau-Dienste (WhatsApp, iMessage, Facebook, Slack …) führen kein
// JavaScript aus und sähen sonst auf jeder Seite dieselben Tags aus index.html. Sie bekommen hier eine Mini-Seite
// mit den passenden Tags (CMS „SEO & Link-Vorschau“, Trikot-Seiten automatisch).
// Alle anderen Anfragen (Menschen, Google) laufen unverändert weiter; bei Fehlern ebenfalls.
//
// CC-SITE-GATE: Davor liegt der Passwortschutz (src/lib/siteGate.ts), solange SITE_PASSWORD in Vercel gesetzt ist.
import { isPreviewBot, jerseyIdFromPath, jerseyMeta, mergeSeoContent, pageMeta, renderPreviewPage, type JerseyForSeo } from "./src/lib/seo";
import { checkSiteGate } from "./src/lib/siteGate";
import { rest, supabaseUrl } from "./api/_supabase";

export const config = {
  // Alles, auch Skripte und Bilder — sonst wäre der Passwortschutz über die Dateien umgehbar
  matcher: ["/(.*)"],
};

/** Link-Vorschau nur für Seiten: keine Dateien (mit Endung), keine API, keine gebauten Assets */
const isPage = (pathname: string) => !/^\/(api|assets)\/|\.[a-zA-Z0-9]+$/.test(pathname);

const JERSEY_FIELDS = "id,team,name,year,size,condition,league,sale_price_cents,price_cents,listing_type,image_urls,image_url";

export default async function middleware(request: Request): Promise<Response | undefined> {
  // Bewusst außerhalb von try/catch: Ein Fehler hier darf die geschützte Seite nicht öffnen.
  const gate = await checkSiteGate(request, process.env.SITE_PASSWORD);
  if (gate) return gate;

  const { pathname } = new URL(request.url);
  if (!isPage(pathname) || !isPreviewBot(request.headers.get("user-agent"))) return undefined;

  try {
    const base = supabaseUrl();
    const content = mergeSeoContent(await rest<{ key: string; value: unknown }[]>("site_content?select=key,value&key=like.seo.*"));
    let meta = pageMeta(pathname, content, base);

    const jerseyId = jerseyIdFromPath(pathname);
    if (jerseyId) {
      const [jersey] = await rest<JerseyForSeo[]>(`user_jerseys?select=${JERSEY_FIELDS}&id=eq.${jerseyId}&deleted_at=is.null&limit=1`);
      if (jersey) meta = jerseyMeta(jersey, content, base);
    }

    return new Response(renderPreviewPage(meta), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
    });
  } catch {
    return undefined;
  }
}
