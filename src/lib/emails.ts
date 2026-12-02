/**
 * Tolerant recipient parsing.
 *
 * People paste contact lists in every shape: newline separated, comma
 * separated, `Name <email@x.com>`, quoted display names, semicolons from
 * Outlook exports. We accept all of those and report what we could not use
 * rather than silently dropping it.
 */

export type ParsedRecipient = { email: string; name: string };
export type ParseResult = { accepted: ParsedRecipient[]; rejected: string[] };

// Deliberately permissive: we are a paste-cleaner, not an RFC 5322 parser.
// Anything with a single @, no control characters, and a dotted TLD gets in —
// deliverability is Gmail's problem, not ours.
const EMAIL_RE = /^[^\s@<>(),:;]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

/** `  Bad <a@b.com>  ` / `mailto:x` → `a@b.com` (lowercased, trimmed). */
export function normalizeEmail(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/^mailto:/i, "")
    .replace(/^<|>$/g, "")
    .replace(/["']/g, "")
    .trim()
    .toLowerCase();
}

export function isEmail(value: string): boolean {
  return EMAIL_RE.test(value);
}

export function parseRecipients(input: string | string[]): ParseResult {
  const text = Array.isArray(input) ? input.join(", ") : String(input ?? "");
  const accepted: ParsedRecipient[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();

  const add = (email: string, name: string) => {
    if (seen.has(email)) return;
    seen.add(email);
    accepted.push({ email, name });
  };

  // 1. Pull out every `Display Name <email>` pair first, so the name tokens
  //    are never mistaken for their own (invalid) entries.
  let leftovers = "";
  let lastIndex = 0;
  const bracketed = /([^,;<>\n]*)<\s*([^>\s]+?)\s*>/g;
  let m: RegExpExecArray | null;
  while ((m = bracketed.exec(text)) !== null) {
    leftovers += ` ${text.slice(lastIndex, m.index)}`;
    lastIndex = m.index + m[0].length;
    const name = m[1].replace(/[,;]/g, " ").replace(/["']/g, "").trim();
    const email = normalizeEmail(m[2]);
    if (isEmail(email)) add(email, name);
    else rejected.push(m[0].trim());
  }
  leftovers += text.slice(lastIndex);

  // 2. Whatever is left is a flat list of bare addresses.
  for (const token of leftovers.split(/[\s,;]+/)) {
    if (!token) continue;
    const email = normalizeEmail(token);
    if (isEmail(email)) add(email, "");
    else rejected.push(token);
  }

  return { accepted, rejected };
}
