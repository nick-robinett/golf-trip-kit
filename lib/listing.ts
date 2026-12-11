// Reads a rental listing's link preview (the same tags a text message uses to show a card) into lodging details.
// Airbnb's preview title reads like "Home in Scottsdale · ★4.98 · 4 bedrooms · 8 beds · 2 baths", with the
// listing's own name as the description. Vrbo gives a title (sometimes "Sleeps 14 | …"), a description and a photo.
// Anything missing is just left for the organizer to fill in.

export type ListingFacts = {
  name: string;          // the listing's own name
  where: string;         // e.g. "Home in Scottsdale · Airbnb"
  photo: string | null;  // the preview photo's address
  stats: [string, string][]; // e.g. [["4", "bedrooms"], ["2", "baths"], ["12", "sleeps"]]
  site: string;          // "Airbnb", "Vrbo", or the site's name
};

const decode = (s: string) => s
  .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

// The preview tags from a page's HTML: og:title, og:description, og:image, og:site_name, plus the <title>.
export function previewTags(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  const head = html.slice(0, 400_000);
  for (const m of head.matchAll(/<meta\s+[^>]*>/gi)) {
    const key = (m[0].match(/(?:property|name)=["']([^"']+)["']/i) || [])[1]?.toLowerCase();
    const val = (m[0].match(/content=["']([^"']*)["']/i) || [])[1];
    if (key && val && /^(og:(title|description|image|site_name)|description)$/.test(key) && !(key in out)) out[key] = decode(val);
  }
  const t = head.match(/<title[^>]*>([^<]*)<\/title>/i);
  if (t) out.title = decode(t[1]);
  return out;
}

export function readListing(tags: Record<string, string>, url: string): ListingFacts {
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  const site = /airbnb\./.test(host) ? "Airbnb" : /vrbo\.|homeaway\./.test(host) ? "Vrbo" : tags["og:site_name"] || host;
  const title = tags["og:title"] || tags.title || "";
  const text = `${title} · ${tags["og:description"] ?? ""} · ${tags.description ?? ""}`;
  const num = (re: RegExp) => (text.match(re) || [])[1];
  const stats: [string, string][] = [];
  const beds = num(/(\d+)\s*bedrooms?/i);
  const baths = num(/(\d+(?:\.\d)?)\s*(?:bathrooms?|baths?)/i);
  const sleeps = num(/sleeps\s*(\d+)/i) ?? num(/(\d+)\s*guests/i);
  const allBeds = num(/(\d+)\s*beds\b/i);
  if (beds) stats.push([beds, "bedrooms"]);
  if (allBeds && !sleeps) stats.push([allBeds, "beds"]);
  if (baths) stats.push([baths, "baths"]);
  if (sleeps) stats.push([sleeps, "sleeps"]);

  let name: string, where: string;
  if (site === "Airbnb") {
    // Title: "Home in Scottsdale · ★4.98 · 4 bedrooms…"; the description is the listing's name.
    name = tags["og:description"] || title.split(" · ")[0];
    where = `${title.split(" · ")[0] || "A rental"} · Airbnb`;
  } else {
    // "Sleeps 14 | Golf Retreat, Putting Green - Scottsdale - Reserve Now - 2027 - Vrbo"
    const parts = title.replace(/^sleeps\s*\d+\s*\|\s*/i, "").split(/\s+[-|]\s+/).filter((p) => !/^(reserve now|\d{4}|vrbo|airbnb)$/i.test(p.trim()));
    name = parts[0] ?? title;
    where = [parts[1], site].filter(Boolean).join(" · ");
  }
  return { name: name.slice(0, 60), where: where.slice(0, 60), photo: tags["og:image"] || null, stats: stats.slice(0, 4), site };
}
