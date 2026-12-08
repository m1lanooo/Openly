/** Turning pasted text, Markdown and exported HTML into safe note HTML. */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeUrl = (u: string) => (/^(https?:|mailto:)/i.test(u.trim()) ? u.trim() : null);

function inline(s: string) {
  let out = esc(s);
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text, url) => {
    const u = safeUrl(url.replace(/&amp;/g, "&"));
    return u ? `<a href="${esc(u)}">${text}</a>` : text;
  });
  out = out.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2">$2</a>');
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/__(.+?)__/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>").replace(/(^|\s)_(?!\s)(.+?)_(?=\s|$|[.,!?])/g, "$1<em>$2</em>");
  return out;
}

/** Markdown (or plain text) → note HTML. Covers what notes actually use. */
export function markdownToHtml(src: string): string {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  let out = "";
  let list: "ul" | "ol" | "task" | null = null;
  const close = () => {
    if (list) out += list === "ol" ? "</ol>" : "</ul>";
    list = null;
  };
  const open = (k: "ul" | "ol" | "task") => {
    if (list === k) return;
    close();
    out += k === "ol" ? "<ol>" : k === "task" ? '<ul data-type="taskList">' : "<ul>";
    list = k;
  };
  for (const raw of lines) {
    const l = raw.trim();
    let m: RegExpMatchArray | null;
    if (!l) { close(); continue; }
    if ((m = l.match(/^[-*+] \[( |x|X)\] (.*)/))) {
      open("task");
      const c = m[1].toLowerCase() === "x";
      out += `<li data-type="taskItem" data-checked="${c}"><label><input type="checkbox"${c ? " checked" : ""}><span></span></label><div><p>${inline(m[2])}</p></div></li>`;
    } else if ((m = l.match(/^[-*+•] (.*)/))) { open("ul"); out += `<li><p>${inline(m[1])}</p></li>`; }
    else if ((m = l.match(/^\d+[.)] (.*)/))) { open("ol"); out += `<li><p>${inline(m[1])}</p></li>`; }
    else if ((m = l.match(/^(#{1,6}) (.*)/))) { close(); const n = Math.min(3, m[1].length); out += `<h${n}>${inline(m[2])}</h${n}>`; }
    else if ((m = l.match(/^> ?(.*)/))) { close(); out += `<blockquote><p>${inline(m[1])}</p></blockquote>`; }
    else if (/^(-{3,}|\*{3,})$/.test(l)) { close(); out += "<hr>"; }
    else { close(); out += `<p>${inline(l)}</p>`; }
  }
  close();
  return out;
}

const ALLOWED = new Set(["p", "h1", "h2", "h3", "ul", "ol", "li", "strong", "b", "em", "i", "u", "a", "br", "blockquote", "img", "hr", "code", "pre"]);
const MAP: Record<string, string> = { b: "strong", i: "em", h4: "h3", h5: "h3", h6: "h3", div: "p" };

/** Allow-list sanitiser for imported HTML (e.g. Apple Notes exports). Server repeats this in production. */
export function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return esc(node.textContent ?? "");
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as Element;
    const tag = MAP[el.tagName.toLowerCase()] ?? el.tagName.toLowerCase();
    if (["script", "style", "head", "title", "meta", "iframe", "object"].includes(tag)) return "";
    const inner = [...el.childNodes].map(walk).join("");
    if (!ALLOWED.has(tag)) return inner;
    if (tag === "br" || tag === "hr") return `<${tag}>`;
    if (tag === "a") {
      const u = safeUrl(el.getAttribute("href") ?? "");
      return u ? `<a href="${esc(u)}">${inner}</a>` : inner;
    }
    if (tag === "img") {
      const src = el.getAttribute("src") ?? "";
      return /^data:image\/(png|jpe?g|gif|webp);/i.test(src) ? `<img src="${esc(src)}">` : "";
    }
    if (tag === "p" && !inner.trim()) return "";
    return `<${tag}>${inner}</${tag}>`;
  };
  return walk(doc.body);
}

/** Split pasted text into notes on lines that contain only "===". */
export function splitPasted(text: string): string[] {
  return text
    .split(/\n\s*={3,}\s*\n/)
    .map((x) => x.trim())
    .filter(Boolean);
}
