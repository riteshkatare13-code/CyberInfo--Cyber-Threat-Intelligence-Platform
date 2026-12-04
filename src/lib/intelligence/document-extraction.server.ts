// Lets a SOC analyst hand the pipeline a real-world source document — a PDF
// incident report or a URL (vendor advisory, blog post, news article) —
// instead of typing a summary by hand. Text is extracted here, then flows
// through the exact same entity-extraction / MITRE-mapping / risk /
// correlation pipeline as any other incident (see pipeline.server.ts).

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15MB decoded
const MAX_TEXT_CHARS = 20000; // keep downstream NLP + storage reasonable


const MAX_HTML_BYTES = 5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const l = ip.toLowerCase();
    return l === "::1" || l === "::" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

/** Blocks URLs that would make the server fetch internal resources (SSRF). */
async function assertPublicUrl(u: URL): Promise<void> {
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Only http:// and https:// URLs are supported.");
  if (u.username || u.password) throw new Error("URLs with embedded credentials are not allowed.");
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Internal addresses cannot be fetched.");
  }
  const { isIP } = await import("node:net");
  if (isIP(host)) {
    if (isPrivateIp(host)) throw new Error("Internal addresses cannot be fetched.");
    return;
  }
  const { lookup } = await import("node:dns/promises");
  let addrs: Array<{ address: string }>;
  try {
    addrs = await lookup(host, { all: true });
  } catch {
    throw new Error("Could not resolve that URL's host.");
  }
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error("Internal addresses cannot be fetched.");
}


/** Public backend gate for uploaded URL sources. Performs syntax + SSRF validation
 * before the server makes any network request. Redirects are still re-validated
 * inside safeFetchHtml().
 */
export async function validateTargetUrl(rawUrl: string): Promise<{ allowed: boolean; error?: string }> {
  try {
    const url = new URL(rawUrl);
    await assertPublicUrl(url);
    return { allowed: true };
  } catch (error) {
    return {
      allowed: false,
      error: error instanceof Error ? error.message : "That URL is not safe to fetch.",
    };
  }
}

/** Validates the PDF magic header independently from the filename/extension. */
export function validatePdfBytes(buffer: Buffer): { valid: boolean; error?: string } {
  if (buffer.byteLength < 5 || buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
    return { valid: false, error: "That file is not a valid PDF." };
  }
  if (buffer.byteLength > MAX_PDF_BYTES) {
    return { valid: false, error: `PDF is too large (${Math.round(buffer.byteLength / 1024 / 1024)}MB). Max 15MB.` };
  }
  return { valid: true };
}

async function safeFetchHtml(startUrl: string): Promise<{ html: string; finalUrl: string }> {
  let current = new URL(startUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(current);
    const res = await fetch(current, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CyberInfoBot/1.0; +incident-report-ingestion)" },
      redirect: "manual", // re-validate every hop, otherwise a public URL can 302 to 169.254.169.254
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, current);
      continue;
    }
    if (!res.ok) throw new Error(`Could not fetch that URL (HTTP ${res.status}).`);
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!/(text\/html|application\/xhtml\+xml)/.test(ct)) {
      throw new Error(`That URL returned "${ct || "unknown"}" content, not a readable web page.`);
    }
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_HTML_BYTES) throw new Error("That page is too large to process.");
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > MAX_HTML_BYTES) throw new Error("That page is too large to process.");
    return { html: buf.toString("utf8"), finalUrl: current.toString() };
  }
  throw new Error("Too many redirects.");
}

export interface ExtractedDocument {
  title: string;
  text: string;
}

/** Extracts text from a base64-encoded PDF. */
export async function extractPdfText(base64: string, filename: string): Promise<ExtractedDocument> {
  if (!/\.pdf$/i.test(filename)) {
    throw new Error("Only .pdf files can be submitted.");
  }
  const buffer = Buffer.from(base64, "base64");
  // Check the real file signature — never trust the extension or MIME type.
  const pdfCheck = validatePdfBytes(buffer);
  if (!pdfCheck.valid) throw new Error(pdfCheck.error);

  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: buffer });
  let text: string;
  try {
    const result = await parser.getText();
    text = result.text;
  } catch {
    throw new Error("That PDF could not be read — it may be corrupt or password-protected.");
  } finally {
    await parser.destroy();
  }

  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    throw new Error("Could not extract any text from this PDF — it may be a scanned image without a text layer.");
  }

  const title = filename.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim() || "Uploaded PDF Report";
  return { title, text: cleaned.slice(0, MAX_TEXT_CHARS) };
}

/** Fetches a URL and extracts the main article/report content, discarding nav/ads/boilerplate. */
export async function extractUrlText(url: string): Promise<ExtractedDocument> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("That doesn't look like a valid URL.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }

  const { html, finalUrl } = await safeFetchHtml(parsed.toString());

  // Readability (the same library behind Firefox's Reader View) does real
  // main-content extraction — stripping navigation, ads, and boilerplate
  // rather than just grabbing every <p> tag on the page.
  const { JSDOM } = await import("jsdom");
  const { Readability } = await import("@mozilla/readability");
  const dom = new JSDOM(html, { url: finalUrl });
  const article = new Readability(dom.window.document).parse();

  const title = article?.title?.trim() || dom.window.document.title?.trim() || parsed.hostname;
  let text = article?.textContent?.replace(/\s+/g, " ").trim() ?? "";

  if (!text) {
    // Fallback: strip tags crudely rather than fail outright.
    text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (!text) {
    throw new Error("Could not extract any readable text from that page.");
  }

  return { title: title.slice(0, 200), text: text.slice(0, MAX_TEXT_CHARS) };
}
