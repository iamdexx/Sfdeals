"""Tiny Markdown subset renderer for the reviewed seller copy in sfdeals/seo/content/*.md (stdlib only).
Supports: front matter, #/## headings, paragraphs, ordered/unordered lists, tables, **bold**, *italic*, [links](url),
--- rules and HTML comments. Output is escaped HTML."""
import html
import re

from . import config

FLAG_RE = re.compile(r"\[(OFFICIAL URL NEEDED|VERIFY)[^\]]*\]")
LINK_RE = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
BOLD_RE = re.compile(r"\*\*(.+?)\*\*")
ITAL_RE = re.compile(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])")


def front_matter(text):
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    meta = {}
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip().strip('"')
        text = text[m.end():]
    return meta, text


def substitute(text):
    """Config placeholders. [DOMAIN]/path links become site-relative so the canonical host stays a single config value."""
    text = text.replace("[DOMAIN]/", "/").replace("[CONTACT EMAIL]", config.CONTACT_EMAIL).replace("[BRAND]", config.BRAND)
    return text


def flag_comments(text):
    """Unverified-fact markers become HTML comments (invisible to visitors, greppable for the pre-launch check)."""
    return FLAG_RE.sub(lambda m: "\x00" + m.group(0)[1:-1] + "\x01", text)


def inline(s):
    s = html.escape(s, quote=False)
    s = LINK_RE.sub(lambda m: f'<a href="{html.escape(m.group(2), quote=True)}"' + (' rel="noopener"' if m.group(2).startswith("http") else "") + f">{m.group(1)}</a>", s)
    s = BOLD_RE.sub(r"<strong>\1</strong>", s)
    s = ITAL_RE.sub(r"<em>\1</em>", s)
    return s.replace("\x00", "<!-- ").replace("\x01", " -->")


def split_row(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def sections(body):
    """Split into [(heading_or_None, [lines])] on '## ' headings; a leading '# ' H1 line is dropped."""
    out, cur = [], (None, [])
    for line in body.splitlines():
        if line.startswith("# ") and not out and cur[0] is None and not cur[1]:
            continue
        if line.startswith("## "):
            out.append(cur)
            cur = (line[3:].strip(), [])
        else:
            cur[1].append(line)
    out.append(cur)
    return [s for s in out if s[0] or any(l.strip() for l in s[1])]


def blocks(lines, form_html=""):
    h, i = [], 0
    n = len(lines)
    while i < n:
        line = lines[i]
        if not line.strip():
            i += 1
        elif line.strip().startswith("<!--"):
            if "FORM" in line:
                h.append(form_html)
            i += 1
        elif line.strip() == "---":
            h.append("<hr>")
            i += 1
        elif line.startswith("|"):
            rows = []
            while i < n and lines[i].startswith("|"):
                rows.append(lines[i]); i += 1
            head = split_row(rows[0])
            body = [split_row(r) for r in rows[2:]]
            h.append("<div class=\"tbl\"><table><thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in head) + "</tr></thead><tbody>"
                     + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in body) + "</tbody></table></div>")
        elif re.match(r"\d+\.\s", line):
            items = []
            while i < n and re.match(r"\d+\.\s", lines[i]):
                items.append(re.sub(r"^\d+\.\s+", "", lines[i])); i += 1
            h.append("<ol>" + "".join(f"<li>{inline(x)}</li>" for x in items) + "</ol>")
        elif re.match(r"[-*]\s", line):
            items = []
            while i < n and re.match(r"[-*]\s", lines[i]):
                items.append(lines[i][2:]); i += 1
            h.append("<ul>" + "".join(f"<li>{inline(x)}</li>" for x in items) + "</ul>")
        else:
            para = []
            while i < n and lines[i].strip() and not lines[i].startswith(("|", "<!--")) and not re.match(r"(\d+\.|[-*])\s", lines[i]) and lines[i].strip() != "---":
                para.append(lines[i].strip()); i += 1
            h.append("<p>" + inline(" ".join(para)) + "</p>")
    return "".join(h)


def faq_pairs(lines):
    pairs, q, a = [], None, []
    for line in lines:
        m = re.fullmatch(r"\*\*(.+)\*\*", line.strip())
        if m:
            if q:
                pairs.append((q, " ".join(a).strip()))
            q, a = m.group(1), []
        elif line.strip() and q:
            a.append(line.strip())
    if q:
        pairs.append((q, " ".join(a).strip()))
    return pairs


def plain(s):
    """Markdown inline -> plain text (for schema and visible-text checks)."""
    s = LINK_RE.sub(r"\1", s)
    return re.sub(r"[*`]", "", s)


def render(path_text, form_html="", faq_renderer=None):
    """Returns (meta, body_html, faq_pairs, main_html). body_html includes the form; main_html excludes it."""
    meta, body = front_matter(path_text)
    body = flag_comments(substitute(body))
    parts, faq, main = [], [], []
    for head, lines in sections(body):
        if head and head.lower().startswith("frequently asked"):
            faq = [(plain(q), plain(a)) for q, a in faq_pairs(lines)]
            chunk = faq_renderer(faq) if faq_renderer else ""
        else:
            chunk = (f"<h2>{inline(head)}</h2>" if head else "") + blocks(lines, form_html)
        parts.append(chunk)
        if not (head and any("FORM" in l for l in lines)):
            main.append(chunk)
        else:
            main.append((f"<h2>{inline(head)}</h2>" if head else "") + blocks(lines, ""))
    return meta, "".join(parts), faq, "".join(main)
