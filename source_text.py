"""Read bounded, complete paragraphs from a source page without navigation text."""
from __future__ import annotations

import datetime as dt
import hashlib
import http.client
from html.parser import HTMLParser
import re
import unicodedata
from urllib.parse import urlsplit
import urllib.error
import urllib.request

MAX_BYTES = 400_000
SKIP = {'head', 'nav', 'header', 'footer', 'script', 'style', 'noscript', 'svg', 'form', 'aside'}
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}
BLOCKS = {'main', 'article', 'section', 'div', 'details', 'summary', 'p', 'li', 'ul', 'ol', 'dl', 'dt', 'dd',
          'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'tr', 'td', 'th', 'pre'}
BOILERPLATE = re.compile(r'^(?:accept all cookies|manage cookies|cookie preferences|we use cookies|'
                         r'enable javascript|please enable javascript|access denied|sign in to continue)\b', re.I)


def _host(url):
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.port not in (None, 443):
        raise ValueError('Only a normal HTTPS source is allowed')
    return parsed.hostname.lower().rstrip('.')


class _SameHostRedirect(urllib.request.HTTPRedirectHandler):
    max_redirections = 3
    max_repeats = 2

    def __init__(self, host):
        self.host = host

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if _host(newurl) != self.host:
            raise ValueError('Source redirect changed its host')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class _Paragraphs(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.buffer = []
        self.buffer_scope = 'body'
        self.buffer_heading = False
        self.blocks = []

    def _flush(self):
        text = re.sub(r'\s+', ' ', ''.join(self.buffer)).strip()
        if text and not BOILERPLATE.search(text):
            self.blocks.append((self.buffer_scope, self.buffer_heading, text))
        self.buffer = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in BLOCKS:
            self._flush()
        if tag == 'br' and self.buffer:
            self.buffer.append(' ')
        if tag in VOID:
            return
        main = tag == 'main' or attrs.get('role') == 'main' or attrs.get('id', '').lower() in {'main-content', 'maincontent', 'page-content'}
        inherited_skip = any(frame[1] for frame in self.stack)
        content_scope = main or tag == 'article' or any(frame[2] or frame[3] for frame in self.stack)
        # Collapsed FAQ answers are source text even when initially hidden in the
        # UI. Still discard hidden layout outside the body and all navigation.
        hidden_layout = ('hidden' in attrs or attrs.get('aria-hidden') == 'true') and not content_scope
        skip = inherited_skip or tag in SKIP or attrs.get('role') in {'navigation', 'banner', 'contentinfo', 'search'} or hidden_layout
        self.stack.append((tag, skip, main, tag == 'article'))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag in BLOCKS or tag in SKIP or tag in {'body', 'html'}:
            self._flush()
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        if any(frame[1] for frame in self.stack):
            return
        scope = 'main' if any(f[2] for f in self.stack) else 'article' if any(f[3] for f in self.stack) else 'body'
        heading = any(f[0] in {'h1', 'h2', 'h3', 'h4', 'h5', 'h6'} for f in self.stack)
        if self.buffer and (scope != self.buffer_scope or heading != self.buffer_heading):
            self._flush()
        self.buffer_scope, self.buffer_heading = scope, heading
        self.buffer.append(data)

    def finish(self, truncated=False):
        self.close()
        if truncated:
            # Never present a last paragraph cut off by the response byte limit.
            self.buffer = []
        else:
            self._flush()
        for scope in ('main', 'article', 'body'):
            blocks = [(heading, text) for owner, heading, text in self.blocks
                      if owner == scope and (scope != 'body' or heading or len(text) >= 45)]
            if scope != 'body':
                # A short list item can carry the actual fact (e.g. "implant").
                # Keep such items together with their preceding explanation;
                # preserve original paragraph boundaries and all source words.
                grouped = []
                for heading, text in blocks:
                    if not heading and len(text) < 45 and grouped and not grouped[-1][0]:
                        grouped[-1] = (False, grouped[-1][1] + '\n\n' + text)
                    else:
                        grouped.append((heading, text))
                blocks = grouped
            paragraphs = [text for heading, text in blocks if not heading]
            minimum = 180 if scope != 'body' else 300
            if paragraphs and sum(map(len, paragraphs)) >= minimum:
                return blocks
        return []


def _signature(text):
    text = unicodedata.normalize('NFKC', text).casefold()
    words = re.findall(r'[a-z0-9]+', text)
    phrases = {' '.join(words[i:i + 4]) for i in range(max(0, len(words) - 3))}
    for run in re.findall(r'[\u3400-\u9fff]+', text):
        phrases.update(run[i:i + 4] for i in range(max(0, len(run) - 3)))
    return phrases


def _choose(blocks, date, avoid, max_chars):
    if not blocks:
        return None
    avoid = [avoid] if isinstance(avoid, str) else avoid
    used = [_signature(text) for text in avoid if isinstance(text, str) and text.strip()]
    used = [signature for signature in used if signature]
    coverage = []
    for heading, text in blocks:
        signature = _signature(text)
        score = max((len(signature & old) / max(1, min(len(signature), len(old))) for old in used), default=0.0) if signature else 0.0
        coverage.append(score)
    windows = []
    seen = set()
    for anchor, (heading, _) in enumerate(blocks):
        if heading:
            continue
        # Keep one preceding paragraph for context, or the section heading itself.
        start = max(0, anchor - 1)
        heading_before = next((text for is_heading, text in reversed(blocks[:start]) if is_heading), '')
        chosen = [heading_before] if heading_before else []
        indices = []
        for index in range(start, len(blocks)):
            text = blocks[index][1]
            if sum(map(len, chosen)) + len(text) + 2 * len(chosen) > max_chars:
                break
            chosen.append(text)
            if not blocks[index][0]:
                indices.append(index)
        if not indices:
            continue
        excerpt = '\n\n'.join(chosen)
        if len(excerpt) < 180 or excerpt in seen:
            continue
        seen.add(excerpt)
        score = sum(coverage[i] for i in indices) / len(indices)
        windows.append((score, excerpt))
    if not windows:
        return None
    # Avoid tiny tail snippets when a substantial complete-paragraph window exists.
    longest = max(len(text) for _, text in windows)
    windows = [(score, text) for score, text in windows if len(text) >= min(1800, longest * .65)]
    best = min(score for score, _ in windows)
    options = [text for score, text in windows if score <= best + .04]
    try:
        rotation = dt.date.fromisoformat(str(date)).toordinal() if date else 0
    except ValueError:
        rotation = int(hashlib.sha256(str(date).encode()).hexdigest()[:12], 16)
    return options[rotation % len(options)]


def source_excerpt(url, *, date='', avoid=(), max_chars=5500):
    """Return a dated window of original complete paragraphs, or None on failure.

    Windows remain in source order. Navigation is never treated as article text;
    headings and a preceding paragraph preserve nearby context. The date rotates
    among low-overlap windows instead of always returning a page's first 5 KB.
    """
    if type(max_chars) is not int or not 5000 <= max_chars <= 6000:
        return None
    try:
        host = _host(url)
        request = urllib.request.Request(url, headers={'User-Agent': 'ViralQuiz-Education/3.5 (source verification)', 'Accept': 'text/html'})
        opener = urllib.request.build_opener(_SameHostRedirect(host))
        with opener.open(request, timeout=8) as response:
            if _host(response.geturl()) != host:
                return None
            content_type = response.headers.get('Content-Type', '')
            if content_type.split(';', 1)[0].strip().lower() not in {'text/html', 'application/xhtml+xml'}:
                return None
            raw = response.read(MAX_BYTES)
            charset = re.search(r'charset\s*=\s*["\']?([^;\s"\']+)', content_type, re.I)
        encoding = charset.group(1) if charset else 'utf-8'
        try:
            html = raw.decode(encoding, errors='replace')
        except LookupError:
            html = raw.decode('utf-8', errors='replace')
        parser = _Paragraphs()
        parser.feed(html)
        return _choose(parser.finish(truncated=len(raw) == MAX_BYTES), date, avoid, max_chars)
    except (OSError, ValueError, TypeError, AttributeError, TimeoutError, urllib.error.URLError, http.client.HTTPException):
        return None
