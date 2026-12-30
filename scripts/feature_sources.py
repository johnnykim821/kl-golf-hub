"""Read public article text. No cookies, authentication, javascript, or paywall bypass."""
import html
import re
import urllib.request
from urllib.parse import urlsplit

AGENT = 'KLFairway/1.0 (https://johnnykim821.github.io/kl-golf-hub/)'
HOSTS = ('bbc.com', 'bbc.co.uk', 'espn.com', 'skysports.com', 'golf.com', 'golfmonthly.com',
         'golfwrx.com', 'mygolfspy.com', 'nationalclubgolfer.com', 'en.wikipedia.org', 'wikimedia.org', 'pgatour.com',
         'lpga.com', 'theopen.com', 'usga.org', 'onthisday.com', 'tigerwoods.com')


def allowed(url):
    parts = urlsplit(url)
    return parts.scheme == 'https' and any(parts.netloc == h or parts.netloc.endswith('.' + h) for h in HOSTS)


class Redirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed(newurl):
            raise ValueError('Unexpected article destination')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def read(url):
    if not allowed(url):
        raise ValueError('Unexpected article URL')
    request = urllib.request.Request(url, headers={'User-Agent': AGENT})
    with urllib.request.build_opener(Redirects()).open(request, timeout=15) as r:
        return r.read(5_000_000).decode('utf-8', 'replace')


def clean(raw):
    text = html.unescape(re.sub(r'<[^>]*>', '', raw))
    return re.sub(r'\s+', ' ', re.sub(r'\[\d+\]', '', text)).strip()


def paragraphs(raw):
    raw = re.sub(r'<(script|style|nav|aside|footer|noscript)\b[^>]*>.*?</\1>', '', raw, flags=re.I | re.S)
    article = re.search(r'<article\b[^>]*>(.*?)</article>', raw, re.I | re.S)
    if article and len(article[1]) > 1200:
        raw = article[1]
    rows = []
    for p in re.findall(r'<p\b[^>]*>(.*?)</p>', raw, re.I | re.S):
        line = clean(p)
        if len(line) > 45 and not re.search(
            r'cookie|subscribe|click here|privacy policy|newsletter|sign up|affiliate|all rights reserved|our site|follow us|terms of use|commission|your inbox|skip to|please use|advertisement', line, re.I
        ):
            rows.append(line)
    return list(dict.fromkeys(rows))
