#!/usr/bin/env python3
"""Legal updates: turns posts into web pages. Standard library only.

  updates.py build           rebuild /updates/, the home page lists, feed and sitemap
  updates.py from-issue      add or change the post in the GitHub issue that started the workflow
  updates.py sync-facebook   add new posts from the Facebook Page (needs FB_PAGE_TOKEN)

Each post is one text file in content/updates/, named after its web address. Delete a file to remove its page.
Add the line "undated: yes" to a file's header to leave its dates off the website.
"""
import html, json, os, re, shutil, sys, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(os.environ.get('SITE_ROOT', Path(__file__).resolve().parent.parent))
POSTS, OUT = ROOT / 'content/updates', ROOT / 'updates'
SITE = 'https://haxxansher.github.io'
PKT = timezone(timedelta(hours=5))
MIN_AUTO = 300      # characters; shorter Facebook posts are not imported
GRAPH = 'https://graph.facebook.com/v26.0'

# folder: (English label, Urdu label, words that suggest the topic)
TOPICS = {
 'cybercrime': ('Cybercrime and digital privacy', 'سائبر کرائم اور ڈیجیٹل پرائیویسی', 'nccia|peca|cyber|cybercrime|privacy|hacking|hacked|blackmail|online fraud|social media|سائبر|پیکا|پرائیویسی|ہیک|بلیک میل|آن لائن فراڈ|سوشل میڈیا'),
 'fia-offloading': ('FIA, offloading and travel', 'ایف آئی اے، آف لوڈنگ اور سفر', 'offload|off load|fia|ecl|pcl|stop list|airport|immigration officer|آف لوڈ|ایف آئی اے|ایئرپورٹ|ائیرپورٹ|سفری پابند'),
 'passport-visa': ('Passport and visa', 'پاسپورٹ اور ویزا', 'passport|visa|embassy|deport|پاسپورٹ|ویزا|ویزہ|سفارت|ڈی پورٹ'),
 'silver-notice': ('INTERPOL Silver Notice', 'انٹرپول سلور نوٹس', 'silver notice|سلور نوٹس'),
 'interpol': ('INTERPOL notices', 'انٹرپول نوٹس', 'interpol|red notice|انٹرپول|ریڈ نوٹس'),
 'criminal-bail': ('Criminal cases and bail', 'فوجداری مقدمات اور ضمانت', 'bail|fir|police|arrest|crpc|ppc|criminal|zamanat|giraftar|ضمانت|ایف آئی آر|پولیس|گرفتار|فوجداری|مقدمہ درج'),
 'property-inheritance': ('Property and inheritance', 'جائیداد اور وراثت', 'property|inherit|land|plot|registry|mutation|tenant|rent|partition|jaidad|zameen|wirasat|virasat|جائیداد|وراثت|زمین|پلاٹ|رجسٹری|انتقال|کرایہ|تقسیم'),
 'family-guardianship': ('Family and guardianship', 'فیملی اور گارڈین', 'khula|divorce|talaq|nikah|custody|maintenance|dower|haq mehr|guardian|family court|خلع|طلاق|نکاح|حضانت|نان نفقہ|حق مہر|گارڈین|فیملی کورٹ|جہیز'),
 'service-consumer': ('Service, consumer and other matters', 'سروس، صارف اور دیگر معاملات', 'consumer|employee|service tribunal|salary|pension|cheque|صارف|ملازم|ملازمت|پنشن|تنخواہ|چیک'),
 'high-court': ('High Court and constitutional matters', 'ہائی کورٹ اور آئینی معاملات', 'high court|writ|constitution|petition|supreme court|ہائی کورٹ|رٹ|آئین|سپریم کورٹ'),
}
PAGES = {'cybercrime': 'criminal-bail'}   # topics that have no practice page of their own
MONTHS = ('January February March April May June July August September October November December'.split(),
          'جنوری فروری مارچ اپریل مئی جون جولائی اگست ستمبر اکتوبر نومبر دسمبر'.split())
WORDS = {
 'en': dict(title='Legal updates', sub='Plain explanations of Pakistani law and procedure from Rai Hassan Raza Sher, in English and Urdu.', home='Home', all='All legal updates', topic='Topic', wa='Chat on WhatsApp', by='Rai Hassan Raza Sher', role='Advocate High Court, Lahore', pub='Published', upd='Updated', fb='See this post on Facebook', more='More updates', area='How the office helps with this',
            note='General information as of the date shown, not advice on your case. Law and procedure change, so check the current position before you act.', bare='General information, not advice on your case. Law and procedure change, so check the current position before you act.', ask='Assalamualaikum. I read your legal update and would like a consultation:', find='Search the updates', every='All topics', none='No update matches. Try another word or topic.', feed='RSS feed', recent='Recent updates on this topic', empty='The first updates will appear here soon.'),
 'ur': dict(title='قانونی آگاہی', sub='پاکستانی قانون اور عدالتی طریقۂ کار کی آسان وضاحت، رائے حسن رضا شیر کے قلم سے۔', home='صفحۂ اول', all='تمام قانونی معلومات', topic='موضوع', wa='واٹس ایپ پر بات کریں', by='رائے حسن رضا شیر', role='ایڈووکیٹ ہائی کورٹ، لاہور', pub='تاریخِ اشاعت', upd='ترمیم', fb='یہ پوسٹ فیس بک پر دیکھیں', more='مزید معلومات', area='اس معاملے میں دفتر کی خدمات',
            note='یہ درج شدہ تاریخ کے مطابق عمومی معلومات ہیں، آپ کے مقدمے پر قانونی مشورہ نہیں۔ قانون اور طریقۂ کار بدل سکتے ہیں، اس لیے کوئی قدم اٹھانے سے پہلے موجودہ صورتحال معلوم کر لیں۔', bare='یہ عمومی معلومات ہیں، آپ کے مقدمے پر قانونی مشورہ نہیں۔ قانون اور طریقۂ کار بدل سکتے ہیں، اس لیے کوئی قدم اٹھانے سے پہلے موجودہ صورتحال معلوم کر لیں۔', ask='السلام علیکم۔ میں نے آپ کی یہ قانونی تحریر پڑھی ہے اور مشاورت چاہتا/چاہتی ہوں:'),
}
WORDS['ur-Latn'] = WORDS['en']
esc = lambda s: html.escape(str(s), quote=True)
script_json = lambda d: json.dumps(d, ensure_ascii=False).replace('<', '\\u003c')

# ---------- reading and writing posts ----------
def load():
    posts = []
    for f in sorted(POSTS.glob('*.md')):
        head, sep, body = f.read_text('utf-8').removeprefix('---\n').partition('\n---\n')
        if not sep: sys.exit(f'{f.name}: the header must start and end with a line of ---')
        p = dict(re.findall(r'^(\w+): *(.*)$', head, re.M), slug=f.stem, body=body.strip())
        for need in ('title', 'date'):
            if not p.get(need): sys.exit(f'{f.name}: "{need}" is missing')
        p['when'] = moment(p['date'])
        p['changed'] = moment(p['updated']) if p.get('updated') else p['when']
        if p.get('lang') not in WORDS: p['lang'] = language(p['body'])
        if p.get('topic') not in TOPICS: p['topic'] = topic(p['title'] + ' ' + p['body'])
        posts.append(p)
    return sorted(posts, key=lambda p: (p['when'], p['slug']), reverse=True)

def moment(s):
    d = datetime.fromisoformat(s.strip().replace('Z', '+00:00').replace('+0000', '+00:00'))
    return (d if d.tzinfo else d.replace(tzinfo=PKT)).astimezone(PKT)

def save(p):
    POSTS.mkdir(parents=True, exist_ok=True)
    keys = ('title', 'date', 'updated', 'topic', 'lang', 'facebook', 'fb_id', 'issue', 'image', 'undated')
    head = '\n'.join(f'{k}: {" ".join(str(p[k]).split())}' for k in keys if p.get(k))
    (POSTS / f"{p['slug']}.md").write_text(f"---\n{head}\n---\n{p['body'].strip()}\n", 'utf-8')

def language(text):
    letters = re.findall(r'[^\W\d_]', text)
    if sum('\u0600' <= c <= '\u06ff' for c in letters) > len(letters) * .4: return 'ur'
    words = re.findall(r'[a-z]+', text.lower())
    roman = sum(w in {'hai','hain','ka','ki','ke','ko','aur','nahi','nahin','mein','kya','agar','kar','ap','aap','yeh','se','par','liye','koi','ho'} for w in words)
    return 'ur-Latn' if words and roman / len(words) > .12 else 'en'

def topic(text):
    text, best = text.lower(), ('high-court', 0)
    for key, (_, _, words) in TOPICS.items():
        n = len(re.findall(rf'(?<!\w)(?:{words})', text))
        if n > best[1]: best = (key, n)
    return best[0]

def headline(text):
    line = next((l for l in text.splitlines() if re.search(r'\w', l)), 'Legal update')
    line = re.sub(r'#\w+|https?://\S+', '', line)
    line = re.sub(r'^[^\w"“‘(]+|[\s*_:\-–—|]+$', '', line).strip()
    first = re.split(r'(?<=[.!?؟۔])\s', line)[0]
    if len(first) > 90: first = first[:90].rsplit(' ', 1)[0] + '…'
    return first or 'Legal update'

def new_slug(title, top, when):
    words = re.findall(r'[a-z0-9]+', title.lower())
    base = '-'.join(words[:9]) if len(words) >= 3 else f'{top}-{when:%Y-%m-%d}'
    slug, n = base[:80].strip('-'), 2
    while (POSTS / f'{slug}.md').exists() or slug == 'feed':
        slug, n = f'{base[:76]}-{n}', n + 1
    return slug

squash = lambda s: re.sub(r'\W+', '', s).lower()[:160]

def add(body, when, title='', top='', lang='', **extra):
    body = body.replace('\r', '').strip()
    title = title or headline(body)
    top = top if top in TOPICS else topic(title + ' ' + body)
    lang = lang if lang in WORDS else language(body)
    when = when.astimezone(PKT)
    p = dict(extra, slug=new_slug(title, top, when), title=title, body=body, topic=top, lang=lang, date=when.isoformat(timespec='seconds'))
    if p.get('image'): p['image'] = fetch_image(p['image'], p['slug'])
    save(p)
    return p

def fetch_image(url, slug):
    try:
        if not url.startswith('https://'): return ''
        with urllib.request.urlopen(url, timeout=30) as r:
            ext = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'}.get(r.headers.get_content_type())
            data = r.read(4_000_001)
        if not ext or len(data) > 4_000_000: return ''
        f = ROOT / f'assets/updates/{slug}.{ext}'
        f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(data)
        return f'/assets/updates/{f.name}'
    except OSError as e:
        print(f'Picture skipped: {e}'); return ''

# ---------- where posts come from ----------
def unwanted(text):
    if '#noweb' in text.lower(): return 'it has #noweb'
    if len(re.sub(r'#\w+|https?://\S+', '', text).strip()) < MIN_AUTO: return f'it is shorter than {MIN_AUTO} characters'

def from_issue():
    event = json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_text('utf-8'))
    issue = event['issue']
    if issue['user']['login'] != event['repository']['owner']['login']: sys.exit('Only the site owner can publish.')
    raw = (issue.get('body') or '').replace('\r', '')
    parts = dict(re.findall(r'^### (Title|Post|Topic|Facebook link)\n+(.*?)(?=^### (?:Title|Post|Topic|Facebook link)$|\Z)', raw, re.M | re.S))
    parts = {k: '' if v.strip() == '_No response_' else v.strip() for k, v in parts.items()}
    body = parts.get('Post') or raw.strip()
    if not body: return report('Nothing was published because the post is empty.')
    posts, number = load(), str(issue['number'])
    old = next((p for p in posts if p.get('issue') == number), None)
    if not parts and not old and (why := unwanted(body)): return report(f'Not published on the website, because {why}.')
    labels = {v[0]: k for k, v in TOPICS.items()}
    link = parts.get('Facebook link', '')
    if not re.match(r'https://(www\.|m\.|web\.)?facebook\.com/', link): link = ''
    if old:
        title = parts.get('Title') or (headline(body) if not parts else old['title'])
        if (old['body'], old['title']) == (body, title): return report(f"{SITE}/updates/{old['slug']}/ is already up to date.")
        old.update(body=body, title=title, topic=labels.get(parts.get('Topic'), old['topic']), lang=language(body), updated=datetime.now(PKT).isoformat(timespec='seconds'))
        if link: old['facebook'] = link
        save(old); return report(f"Updated: {SITE}/updates/{old['slug']}/")
    if any(squash(p['body']) == squash(body) for p in posts): return report('This post is already on the website.')
    p = add(body, moment(issue['created_at']), parts.get('Title', ''), labels.get(parts.get('Topic'), ''), issue=number, facebook=link)
    report(f"Published: {SITE}/updates/{p['slug']}/ (it can take a few minutes to appear)")

def report(text):
    print(text)
    if os.environ.get('REPORT'): Path(os.environ['REPORT']).write_text(text, 'utf-8')

def sync_facebook():
    token = os.environ.get('FB_PAGE_TOKEN', '').strip()
    if not token: return print('Facebook is not connected yet (no FB_PAGE_TOKEN secret).')
    q = urllib.parse.urlencode({'fields': 'id,message,created_time,permalink_url,full_picture', 'limit': 50})
    req = urllib.request.Request(f'{GRAPH}/me/posts?{q}', headers={'Authorization': f'Bearer {token}'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: found = json.load(r)['data']
    except urllib.error.HTTPError as e:
        sys.exit(f'Facebook refused the request ({e.code}): {e.read().decode("utf-8", "replace")[:400]}')
    posts = load(); known = {p.get('fb_id'): p for p in posts}; seen = {squash(p['body']) for p in posts}
    for item in reversed(found):
        text = (item.get('message') or '').replace('\r', '').strip()
        old = known.get(item['id'])
        if old:
            if text and text != old['body'] and not unwanted(text):
                old.update(body=text, updated=datetime.now(PKT).isoformat(timespec='seconds')); save(old); print('Changed', old['slug'])
            continue
        if unwanted(text) or squash(text) in seen: continue
        p = add(text, moment(item['created_time']), fb_id=item['id'], facebook=item.get('permalink_url', ''), image=item.get('full_picture', ''))
        seen.add(squash(text)); print('Added', p['slug'])

# ---------- pages ----------
def day(d, lang): return f'{d.day} {MONTHS[lang == "ur"][d.month - 1]} {d.year}'
def label(p, lang=None): return TOPICS[p['topic']][(lang or p['lang']) == 'ur']
def attrs(lang): return f'lang="{lang}" dir="{"rtl" if lang == "ur" else "ltr"}"'
BULLET = re.compile(r'^\s*(?:[-*•●▪✅✔☑👉➡🔹🔸📌]\ufe0f?|[0-9۰-۹٠-٩]{1,2}[.)۔])\s*(?=\S)')
def plain(p): return ' '.join(' '.join(BULLET.sub('', l) for l in re.sub(r'https?://\S+|(?<!\w)#\w+|^#+ |[*_]{2}', '', p['body'], flags=re.M).split('\n')).split())
def summary(p, n=155):
    t = plain(p)
    if t.startswith(p['title'].rstrip('…')): t = t[len(p['title'].rstrip('…')):].lstrip(' .:!?؟۔-–—') if not p['title'].endswith('…') else t
    t = t or plain(p)
    return t if len(t) <= n else t[:n].rsplit(' ', 1)[0] + '…'

def inline(s):
    out = []
    for i, bit in enumerate(re.split(r'(https?://[^\s<>"]+)', s)):
        if i % 2:
            url = bit.rstrip('.,;:!?)۔،'); out.append(f'<a class="ltr" href="{esc(url)}" rel="nofollow noopener">{esc(url)}</a>{esc(bit[len(url):])}')
        else: out.append(re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', esc(bit)))
    return ''.join(out)

def render(p):
    text = re.sub(r'(?:\s*(?<!\w)#\w+)+\s*$', '', p['body'])
    lines = text.split('\n')
    first = next((i for i, l in enumerate(lines) if l.strip()), 0)
    if squash(headline(lines[first])) == squash(p['title']) and squash(lines[first]) == squash(p['title']): lines = lines[first + 1:]
    out, para, items, kind = [], [], [], 'ul'
    def flush():
        nonlocal para, items
        if para: out.append('<p>' + '<br>'.join(map(inline, para)) + '</p>'); para = []
        if items: out.append(f'<{kind}>' + ''.join(f'<li>{inline(i)}</li>' for i in items) + f'</{kind}>'); items = []
    for l in lines:
        s = l.strip()
        if not s:
            if para: flush()
        elif m := re.match(r'^#{1,4}\s+(.+)', s): flush(); out.append(f'<h2>{inline(m[1])}</h2>')
        elif (m := BULLET.match(s)) and not s.startswith('**'):
            k = 'ol' if re.match(r'[0-9۰-۹٠-٩]', s) else 'ul'
            if para or (items and k != kind): flush()
            kind = k; items.append(s[m.end():])
        else:
            if items: flush()
            para.append(s)
    flush()
    return '\n'.join(out)

def shell(lang):
    """Header and footer come from the site's own pages, so menus only have to be changed there."""
    src = (ROOT / ('ur/index.html' if lang == 'ur' else 'contact/index.html')).read_text('utf-8')
    src = re.sub(r'(href|src)="\.\./', r'\1="/', src)
    return re.search(r'<a class="skip".*?</header>', src, re.S)[0], re.search(r'<footer>.*?</footer>\s*<div class="bar">.*?</div>', src, re.S)[0]

def page(lang, title, desc, path, main, data, kind='website', image='/assets/share.jpg', extra=''):
    top, foot = shell(lang)
    url = SITE + path
    og = ''.join(f'<meta property="og:{k}" content="{esc(v)}">' for k, v in dict(type=kind, title=title, description=desc, url=url, image=SITE + image).items())
    return f'''<!DOCTYPE html>
<html {attrs(lang)}>
<head>
<meta charset="utf-8">
<title>{esc(title)} | Rai Hassan Raza Sher</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="max-image-preview:large">
<link rel="canonical" href="{url}">
{og}{extra}<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#cfe4f5">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/assets/icon-180.png">
<link rel="alternate" type="application/rss+xml" title="Legal updates" href="/updates/feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anek+Latin:wdth,wght@75..125,300..800&amp;family=Noto+Nastaliq+Urdu:wght@400..700&amp;display=swap">
<link rel="stylesheet" href="/assets/site.css">
<script type="application/ld+json">{script_json(data)}</script>
</head>
<body>
{top}
<main id="main">
{main}
</main>
{foot}
<script src="/assets/site.js" defer></script>
</body>
</html>
'''

def card(p, h='h3'):
    find = esc((p['title'] + ' ' + plain(p)[:600] + ' ' + ' '.join(TOPICS[p['topic']][:2])).lower())
    stamp = '' if p.get('undated') else f'<time datetime="{p["when"].date()}">{day(p["when"], p["lang"])}</time> · '
    return (f'<li {attrs(p["lang"])} data-topic="{p["topic"]}" data-find="{find}"><a href="/updates/{p["slug"]}/"><{h}>{esc(p["title"])}</{h}></a>'
            f'<p>{esc(summary(p))}</p><p class="when">{stamp}{esc(label(p))}</p></li>')

def crumbs(*items): return {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': n, 'item': SITE + u} for i, (n, u) in enumerate(items, 1)]}

def post_page(p, posts):
    w, lang, path = WORDS[p['lang']], p['lang'], f"/updates/{p['slug']}/"
    wa = 'https://wa.me/923006886226?text=' + urllib.parse.quote(f"{w['ask']} {p['title']} {SITE}{path}")
    edited = p['changed'].date() > p['when'].date()
    dates = f'{w["pub"]} <time datetime="{p["when"].isoformat()}">{day(p["when"], lang)}</time>' + (f' · {w["upd"]} <time datetime="{p["changed"].isoformat()}">{day(p["changed"], lang)}</time>' if edited else '')
    if p.get('undated'): dates = esc(label(p))
    pic = f'<img class="pic" src="{esc(p["image"])}" alt="{esc(p["title"])}">' if p.get('image') else ''
    fb = f'<p class="src"><a href="{esc(p["facebook"])}" rel="noopener">{w["fb"]}</a></p>' if p.get('facebook') else ''
    rest = [q for q in posts if q is not p]
    near = ([q for q in rest if q['topic'] == p['topic']] + [q for q in rest if q['topic'] != p['topic']])[:3]
    more = f'<section class="band"><div class="wrap"><h2>{w["more"]}</h2><ul class="posts">{"".join(map(card, near))}</ul></div></section>' if near else ''
    main = f'''<section class="lead"><div class="wrap"><p class="crumb"><a href="{'/ur/' if lang == 'ur' else '/'}">{w['home']}</a> / <a href="/updates/">{w['title']}</a></p><h1 class="long">{esc(p['title'])}</h1><p class="say">{dates}</p></div></section>
<div class="band"><div class="wrap cols"><article class="text post">
{pic}{render(p)}
<p class="note">{w['bare' if p.get('undated') else 'note']}</p>{fb}
</article><aside class="side"><img src="/assets/hassan-raza-sher-small.jpg" width="480" height="600" loading="lazy" alt="Rai Hassan Raza Sher in his advocate’s gown"><h3>{w['by']}</h3><p>{w['role']}</p><p><a class="ltr" href="tel:+923006886226">+92 300 688 6226</a></p><p>{w['area']}: <a href="/{PAGES.get(p['topic'], p['topic'])}/">{esc(TOPICS[PAGES.get(p['topic'], p['topic'])][lang == 'ur'])}</a></p><a class="btn" href="{esc(wa)}">{w['wa']}</a></aside></div></div>
{more}'''
    data = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'BlogPosting', 'headline': p['title'], 'description': summary(p), 'inLanguage': lang, 'datePublished': p['when'].isoformat(), 'dateModified': p['changed'].isoformat(),
         'mainEntityOfPage': SITE + path, 'image': SITE + (p.get('image') or '/assets/share.jpg'), 'articleSection': TOPICS[p['topic']][0],
         'author': {'@type': 'Person', 'name': 'Rai Hassan Raza Sher', 'jobTitle': 'Advocate High Court', 'url': SITE + '/', 'sameAs': ['https://www.facebook.com/HaxanRazaSher', 'https://www.tiktok.com/@haxansher']},
         'publisher': {'@id': SITE + '/#office'}},
        crumbs((w['home'], '/'), (w['title'], '/updates/'), (p['title'], path))]}
    if p.get('undated'): del data['@graph'][0]['datePublished'], data['@graph'][0]['dateModified']
    extra = '' if p.get('undated') else f'<meta property="article:published_time" content="{p["when"].isoformat()}"><meta property="article:modified_time" content="{p["changed"].isoformat()}">'
    return page(lang, p['title'], summary(p), path, main, data, 'article', p.get('image') or '/assets/share.jpg', extra)

def index_page(posts):
    w = WORDS['en']
    used = [k for k in TOPICS if any(p['topic'] == k for p in posts)]
    tools = f'''<form class="find" role="search" onsubmit="return false"><label class="field">{w['find']}<input id="find" type="search" dir="auto"></label><label class="field">{w['topic']}<select id="topic"><option value="">{w['every']}</option>{''.join(f'<option value="{k}">{TOPICS[k][0]}</option>' for k in used)}</select></label></form>''' if len(posts) > 3 else ''
    script = '''<script>{const f=document.getElementById('find'),t=document.getElementById('topic'),li=[...document.querySelectorAll('.posts li')],n=document.getElementById('none');if(f){const go=()=>{const q=f.value.trim().toLowerCase().split(/\\s+/);let c=0;li.forEach(x=>{const ok=(!t.value||x.dataset.topic===t.value)&&q.every(w=>x.dataset.find.includes(w));x.hidden=!ok;c+=ok});n.hidden=c>0};f.addEventListener('input',go);t.addEventListener('change',go)}}</script>''' if tools else ''
    items = f'<ul class="posts">{"".join(card(p, "h2") for p in posts)}</ul>' if posts else f'<p>{w["empty"]}</p>'
    main = f'''<section class="lead"><div class="wrap"><p class="crumb"><a href="/">Home</a> / {w['title']}</p><h1>{w['title']}</h1><p class="say">{w['sub']}</p><p class="say" lang="ur" dir="rtl">{WORDS['ur']['sub']}</p></div></section>
<section class="band"><div class="wrap">{tools}{items}<p id="none" role="status" hidden>{w['none']}</p><p class="src"><a href="/updates/feed.xml">{w['feed']}</a></p></div></section>{script}'''
    data = {'@context': 'https://schema.org', '@graph': [{'@type': 'Blog', 'name': 'Legal updates by Rai Hassan Raza Sher', 'url': SITE + '/updates/', 'inLanguage': ['en', 'ur'], 'publisher': {'@id': SITE + '/#office'}}, crumbs(('Home', '/'), (w['title'], '/updates/'))]}
    return page('en', 'Legal updates on Pakistani law', 'Regular legal awareness posts on Pakistani law in English and Urdu: FIA offloading, bail, property, family and High Court matters.', '/updates/', main, data)

def feed(posts):
    rfc = lambda d: d.strftime('%a, %d %b %Y %H:%M:%S %z')
    items = ''.join(f'<item><title>{esc(p["title"])}</title><link>{SITE}/updates/{p["slug"]}/</link><guid>{SITE}/updates/{p["slug"]}/</guid>{"" if p.get("undated") else f"<pubDate>{rfc(p['when'])}</pubDate>"}<category>{esc(TOPICS[p["topic"]][0])}</category><description>{esc(summary(p, 300))}</description></item>\n' for p in posts[:30])
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Legal updates | Rai Hassan Raza Sher</title><link>{SITE}/updates/</link><atom:link href="{SITE}/updates/feed.xml" rel="self" type="application/rss+xml"/><description>{esc(WORDS["en"]["sub"])}</description>\n{items}</channel></rss>\n'

def fill(path, inner, name='updates'):
    f = ROOT / path; old = f.read_text('utf-8')
    new, n = re.subn(rf'(<!-- {name} -->).*?(<!-- /{name} -->)', lambda m: m[1] + inner + m[2], old, flags=re.S)
    if n != 1: sys.exit(f'{path}: the <!-- {name} --> markers are missing')
    if new != old: f.write_text(new, 'utf-8')

def build():
    posts = load()
    shutil.rmtree(OUT, ignore_errors=True); OUT.mkdir()
    for p in posts:
        (OUT / p['slug']).mkdir(); (OUT / p['slug'] / 'index.html').write_text(post_page(p, posts), 'utf-8')
    (OUT / 'index.html').write_text(index_page(posts), 'utf-8')
    (OUT / 'feed.xml').write_text(feed(posts), 'utf-8')
    for lang, path in (('en', 'index.html'), ('ur', 'ur/index.html')):
        w = WORDS[lang]
        pick = ([p for p in posts if p['lang'] == 'ur'] + [p for p in posts if p['lang'] != 'ur'] if lang == 'ur' else posts)[:3]
        fill(path, f'\n<section class="band" id="updates"><div class="wrap"><h2>{w["title"]}</h2><ul class="posts">{"".join(map(card, pick))}</ul><div class="btns"><a class="btn line" href="/updates/">{w["all"]}</a></div></div></section>\n' if pick else '')
    for key in (k for k in TOPICS if k not in PAGES):
        mine = [p for p in posts if PAGES.get(p['topic'], p['topic']) == key][:5]
        fill(f'{key}/index.html', f'<section><h2>{WORDS["en"]["recent"]}</h2><ul class="posts">{"".join(map(card, mine))}</ul></section>' if mine else '')
    rows = [('/updates/', max((p['changed'] for p in posts), default=None))] + [(f"/updates/{p['slug']}/", p['changed']) for p in posts]
    fill('sitemap.xml', '\n' + ''.join(f'  <url><loc>{SITE}{u}</loc>{f"<lastmod>{d.date()}</lastmod>" if d else ""}</url>\n' for u, d in rows) + '  ')
    print(f'Built {len(posts)} updates.')

if __name__ == '__main__':
    {'build': build, 'from-issue': from_issue, 'sync-facebook': sync_facebook}[sys.argv[1]]()
