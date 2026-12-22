import { describe, expect, it } from "vitest";
import { accessToken, checkSiteGate, GATE_COOKIE, GATE_PATH } from "@/lib/siteGate";

const PW = "test-passwort";
const get = (path: string, cookie?: string) =>
  new Request(`https://calcioclassics.de${path}`, cookie ? { headers: { cookie } } : undefined);
const post = (password: string) =>
  new Request(`https://calcioclassics.de${GATE_PATH}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `password=${encodeURIComponent(password)}`,
  });

describe("Passwortschutz", () => {
  it("ist ohne SITE_PASSWORD aus", async () => {
    expect(await checkSiteGate(get("/"), undefined)).toBeUndefined();
    expect(await checkSiteGate(get("/"), "")).toBeUndefined();
  });

  it("sperrt Seiten, Skripte, Bilder, API und Sitemap", async () => {
    for (const path of ["/", "/shop", "/jersey/x", "/assets/index.js", "/og-calcio-classics.jpg", "/api/sitemap", "/sitemap.xml", "/index.html"]) {
      const res = await checkSiteGate(get(path), PW);
      expect(res?.status, path).toBe(401);
      expect(res?.headers.get("cache-control")).toBe("no-store");
      expect(res?.headers.get("x-robots-tag")).toContain("noindex");
    }
  });

  it("lässt nur das Mail-Logo und die Dateien der Passwortseite offen", async () => {
    expect(await checkSiteGate(get("/brand/mail-logo.png"), PW)).toBeUndefined();
    expect(await checkSiteGate(get("/favicon.svg"), PW)).toBeUndefined();
  });

  it("weist falsche und leere Passwörter ab", async () => {
    for (const wrong of ["falsch", "", " "]) {
      const res = await checkSiteGate(post(wrong), PW);
      expect(res?.status).toBe(403);
      expect(res?.headers.get("set-cookie")).toBeNull();
    }
  });

  it("richtiges Passwort setzt ein sicheres Cookie, das danach reicht", async () => {
    const res = await checkSiteGate(post(PW), PW);
    expect(res?.status).toBe(204);
    const cookie = res!.headers.get("set-cookie")!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toContain(PW);
    expect(await checkSiteGate(get("/shop", `a=b; ${cookie.split(";")[0]}`), PW)).toBeUndefined();
  });

  it("ein neues Passwort macht alte Cookies ungültig", async () => {
    const old = `${GATE_COOKIE}=${await accessToken(PW)}`;
    expect((await checkSiteGate(get("/", old), "neu"))?.status).toBe(401);
    expect((await checkSiteGate(get("/", `${GATE_COOKIE}=quatsch`), PW))?.status).toBe(401);
  });

  it("verrät in der Passwortseite nichts über die Plattform", async () => {
    const html = await (await checkSiteGate(get("/"), PW))!.text();
    expect(html).not.toMatch(/supabase|Trikot|Marktplatz|test-passwort/i);
  });
});
