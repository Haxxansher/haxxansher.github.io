#!/usr/bin/env python3
"""Full-journey browser test of the client platform. All data is invented.

Run from anywhere: python3 platform/test/journey.py
It starts its own server for each language run, on localhost only, and stops it at the end.
"""
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get('JOURNEY_SHOTS', '/home/claude/shots/journey'))
PORT = 8898
BASE = f'http://localhost:{PORT}'
SETUP_CODE = 'test-setup-code-0001'          # the setup code of test/dev.mjs
PASSWORD = 'long test password'              # the throwaway password of test/setup.mjs
LAHORE, NEW_YORK = ZoneInfo('Asia/Karachi'), ZoneInfo('America/New_York')

# Words on buttons and notices: (English, Urdu)
WORDS = {
    'accept': ('Accept', 'منظور کریں'),
    'add_client': ('Add client', 'مؤکل شامل کریں'),
    'add_case': ('Add case', 'مقدمہ شامل کریں'),
    'post': ('Post update', 'پیش رفت درج کریں'),
    'mark_paid': ('Mark paid', 'ادا شدہ درج کریں'),
    'return': ('Return with a note', 'نوٹ کے ساتھ واپس کریں'),
    'open_receipt': ('Open receipt', 'رسید کھولیں'),
    'upload_receipt': ('Upload receipt', 'رسید اپ لوڈ کریں'),
    'add_to_case': ('Upload a document for this case', 'اس مقدمے کی دستاویز اپ لوڈ کریں'),
    'download': ('Download', 'ڈاؤن لوڈ'),
    'disable': ('Disable', 'اکاؤنٹ بند کریں'),
    'make': ('Make client', 'مؤکل بنائیں'),
    'json': ('Export JSON', 'JSON ایکسپورٹ'),
    'add_hours': ('Add hours', 'اوقات شامل کریں'),
    'copy_week': ('Copy Monday to Tuesday to Friday', 'پیر کے اوقات منگل سے جمعہ پر لگائیں'),
    'save': ('Save', 'محفوظ کریں'),
    'saved': ('Settings saved.', 'ترتیبات محفوظ ہو گئیں۔'),
    'sign_out': ('Sign out', 'سائن آؤٹ'),
    'confirmed': ('Confirmed', 'طے شدہ'),
    'tomorrow': ('Tomorrow', 'کل'),
    'book': ('Book a consultation', 'مشاورت کا وقت لیں'),
}

results = []


def check(run, name, ok, detail=''):
    results.append(bool(ok))
    line = f"{'PASS' if ok else 'FAIL'} [{run}] {name}"
    if not ok and detail:
        line += f' :: {detail}'
    print(line.replace('\n', ' ')[:900], flush=True)
    return bool(ok)


AUDIT_JS = r"""(phone) => {
  const shown = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const name = e => `${e.tagName.toLowerCase()}.${e.className} "${(e.textContent || e.name || e.type || '').trim().slice(0, 30)}"`;
  const d = document.documentElement;
  const wide = [];
  if (d.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1) wide.push(`page ${d.scrollWidth}px in ${innerWidth}px`);
  for (const box of document.querySelectorAll('dialog[open]')) if (box.scrollWidth > box.clientWidth + 1) wide.push(`dialog ${box.scrollWidth}>${box.clientWidth}`);
  const unlabelled = [...document.querySelectorAll('input,select,textarea')]
    .filter(e => e.type !== 'hidden' && !e.hidden)
    .filter(e => ![...(e.labels || [])].some(l => l.textContent.trim()) && !(e.getAttribute('aria-label') || '').trim() && !e.getAttribute('aria-labelledby'))
    .map(name);
  const low = phone ? [...document.querySelectorAll('button,a.btn,label.btn,input[type=submit],summary')]
    .filter(shown).filter(e => e.getBoundingClientRect().height < 43.5)
    .map(e => `${name(e)} ${Math.round(e.getBoundingClientRect().height)}px`) : [];
  return { wide, unlabelled, low, h1: [...document.querySelectorAll('h1')].filter(shown).length, lang: d.lang, dir: d.dir, path: location.pathname + location.hash };
}"""


class Person:
    """One browser of its own: a context, one tab, and what went wrong in it."""

    def __init__(self, run, who, tz='Asia/Karachi', browser=None):
        self.run, self.who = run, who
        phone = run.phone
        self.context = (browser or run.browser).new_context(
            viewport={'width': 393, 'height': 852} if phone else {'width': 1280, 'height': 900},
            has_touch=phone, is_mobile=phone, timezone_id=tz, locale='en-GB', accept_downloads=True)
        # Nothing leaves this machine: web fonts are answered with an empty file.
        self.context.route(re.compile(r'^https?://(?!localhost:)'), lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        self.page = self.context.new_page()
        self.page.set_default_timeout(10000)
        self.errors, self.refused = [], []
        self.page.on('console', self._console)
        self.page.on('pageerror', lambda e: self.errors.append(f'pageerror: {e}'))
        self.page.on('response', lambda r: r.status >= 400 and self.refused.append((r.status, r.url.replace(BASE, ''))))

    def _console(self, message):
        if message.type != 'error':
            return
        # A refused request is logged by the browser itself. Which ones are expected is checked separately.
        if re.search(r'Failed to load resource.*status of 4\d\d', message.text):
            return
        self.errors.append(message.text)

    def press(self, target):
        target = self.page.locator(target) if isinstance(target, str) else target
        target.tap() if self.run.phone else target.click()

    def button(self, word, scope='main'):
        return self.page.locator(f'{scope} :is(button, a.btn, label.btn)').filter(has_text=re.compile(f'^{re.escape(self.run.w(word))}$'))

    def language(self):
        """A new browser starts in English. In the Urdu run the person presses the language button once."""
        if self.run.lang == 'ur' and self.page.locator('html').get_attribute('lang') != 'ur':
            with self.page.expect_navigation():
                self.press('header button.lang')
            self.page.locator('html[lang=ur] h1').first.wait_for()

    def goto(self, path):
        self.page.goto(BASE + path)
        self.page.locator('main h1, main h2').first.wait_for()
        self.language()
        self.page.wait_for_load_state('networkidle')

    def section(self, name):
        """Office navigation."""
        link = f'nav.links a[href="#{name}"]'
        if self.page.url.endswith(f'#{name}'):
            self.page.reload()
        else:
            self.press(link)
        self.page.locator(f'{link}[aria-current=page]').wait_for()
        self.page.locator('main h1').wait_for()
        self.page.wait_for_load_state('networkidle')

    def see(self, step, shot=True):
        """Screenshot the step and check the page."""
        self.page.wait_for_load_state('networkidle')
        r = self.run
        if shot:
            r.shots += 1
            self.page.screenshot(path=str(SHOTS / f'{r.lang}-{r.shots:02d}-{step}.png'), full_page=True)
        a = self.page.evaluate(AUDIT_JS, r.phone)
        bad = []
        if self.errors:
            bad.append(f'console: {self.errors}')
            self.errors = []
        if a['wide']:
            bad.append(f"sideways scroll: {a['wide']}")
        if a['lang'] != r.lang or a['dir'] != ('rtl' if r.lang == 'ur' else 'ltr'):
            bad.append(f"lang={a['lang']} dir={a['dir']}")
        if a['unlabelled']:
            bad.append(f"no label: {a['unlabelled']}")
        if a['h1'] != 1:
            bad.append(f"{a['h1']} h1")
        if a['low']:
            bad.append(f"under 44px: {a['low']}")
        check(r.lang, f"page {step} ({self.who} {a['path']})", not bad, '; '.join(bad))

    def text(self):
        return self.page.evaluate('document.body.textContent')

    def refused_is(self, step, *allowed):
        """Every 4xx or 5xx answer since the last call must be one of `allowed` (status, part of the address)."""
        odd = [x for x in self.refused if not any(x[0] == s and p in x[1] for s, p in allowed)]
        check(self.run.lang, f'{step}: no unexpected error answers ({self.who})', not odd, str(odd))
        self.refused = []

    def submit_dialog(self):
        self.press('dialog[open] button[type=submit]')

    def confirm(self):
        self.press('dialog[open] .btns button:not(.line)')

    def one_time_link(self, step):
        code = self.page.locator('dialog[open] code.url')
        code.wait_for()
        link = code.text_content()
        self.see(step)
        self.press('dialog[open] button.close')
        return link

    def upload(self, button, path):
        with self.page.expect_file_chooser() as chooser:
            self.press(button)
        chooser.value.set_files(path)

    def download(self, target):
        with self.page.expect_download() as d:
            self.press(target)
        return Path(d.value.path()).read_bytes()


def clock(moment, tz, lang):
    t = moment.astimezone(tz)
    if lang == 'en':
        return f"{t.hour % 12 or 12}:{t.minute:02d} {'am' if t.hour < 12 else 'pm'}"
    part = 'رات' if t.hour < 4 or t.hour >= 19 else 'صبح' if t.hour < 12 else 'دوپہر' if t.hour < 16 else 'شام'
    return f'{part} {t.hour % 12 or 12}:{t.minute:02d} بجے'


def plain(text):
    """Text without direction marks and with ordinary single spaces."""
    return re.sub(r'\s+', ' ', re.sub('[\u200e\u200f\u061c\u2066-\u2069]', '', text or '')).strip()


class Server:
    def __enter__(self):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            raise RuntimeError(f'port {PORT} is already in use')
        except OSError:
            pass
        self.log = tempfile.TemporaryFile(mode='w+')
        self.p = subprocess.Popen(['node', 'test/dev.mjs'], cwd=ROOT, env={**os.environ, 'PORT': str(PORT), 'PG_PORT': '55448'},
                                  stdout=self.log, stderr=subprocess.STDOUT, start_new_session=True)
        for _ in range(300):
            if self.p.poll() is not None:
                break
            try:
                urllib.request.urlopen(BASE, timeout=1)
                return self
            except OSError:
                time.sleep(0.2)
        self.log.seek(0)
        output = self.log.read()
        self.__exit__()
        raise RuntimeError('the server did not start: ' + output[-800:])

    def __exit__(self, *exc):
        if self.p.poll() is None:
            self.p.send_signal(signal.SIGINT)        # dev.mjs stops its database on this
            try:
                self.p.wait(30)
            except subprocess.TimeoutExpired:
                os.killpg(self.p.pid, signal.SIGKILL)
        self.log.seek(0)
        self.output = self.log.read()


class Run:
    def __init__(self, browser, lang, phone, tmp):
        self.browser, self.lang, self.phone, self.tmp = browser, lang, phone, tmp
        self.shots = 0
        self.step = 'start'
        self.people = []

    def w(self, key):
        return WORDS[key][self.lang == 'ur']

    def check(self, name, ok, detail=''):
        return check(self.lang, f'{self.step} {name}', ok, detail)

    def person(self, who, tz='Asia/Karachi'):
        p = Person(self, who, tz)
        self.people.append(p)
        return p

    # ---- the story ----
    def story(self):
        other_name = 'Farhan Test Qureshi' if self.lang == 'en' else 'فرحان آزمائشی قریشی'
        visitor_name = 'Ayesha Test Malik' if self.lang == 'en' else 'عائشہ آزمائشی ملک'
        secret_case = 'SECRET-CASE-NOTE-7788 witness is unreliable'
        secret_booking = 'SECRET-BOOKING-NOTE-5511 check fee history'

        # 1. First office setup
        self.step = '1'
        office = self.office = self.person('office')
        office.goto('/set-password/')
        office.see('setup')
        page = office.page
        for field, value in [('code', SETUP_CODE), ('name', 'Test Office'), ('login', 'office@example.com'), ('password', PASSWORD), ('again', PASSWORD)]:
            page.fill(f'[name={field}]', value)
        office.press('main form button[type=submit]')
        page.wait_for_url('**/office/**')
        page.locator('.check-list').wait_for()
        office.language()
        self.check('first setup lands on the office with the first-steps box', page.locator('.check-list li').count() == 3)
        office.see('today-first-steps')

        office.press('.check-list a[href="#settings"] >> nth=0')
        page.locator('#set-slot').wait_for()
        office.see('settings-empty')
        days = page.locator('.hours')
        office.press(days.nth(0).locator('button', has_text=self.w('add_hours')))
        days.nth(0).locator('input[type=time]').nth(0).fill('10:00')
        days.nth(0).locator('input[type=time]').nth(1).fill('20:00')
        office.press(office.button('copy_week'))
        for n in (5, 6):
            office.press(days.nth(n).locator('button', has_text=self.w('add_hours')))
        page.fill('#set-pay-en', 'Bank transfer to Test Bank, account title Test Office. Send the receipt here.')
        page.fill('#set-pay-ur', 'ٹیسٹ بینک میں رقم منتقل کریں، اکاؤنٹ کا نام ٹیسٹ آفس۔ رسید یہیں بھیجیں۔')
        office.press(office.button('save'))
        page.get_by_text(self.w('saved')).wait_for()
        office.see('settings-saved')
        page.reload()
        page.locator('#set-slot').wait_for()
        self.check('hours and payment details are kept after a reload',
                   page.locator('.hours input[type=time]').count() == 14 and 'Test Bank' in page.input_value('#set-pay-en'))
        office.section('today')
        self.check('the first-steps box is gone once hours are set', page.locator('.check-list').count() == 0)

        # A client who is already on the books, for the conflict hint
        office.section('clients')
        office.see('clients-empty')
        office.press(office.button('add_client'))
        page.fill('dialog[open] [name=name]', other_name)
        page.fill('dialog[open] [name=phone]', '0300 0000001')
        page.select_option('dialog[open] [name=lang]', self.lang)
        office.submit_dialog()
        office.one_time_link('existing-client-link')
        office.refused_is('1')

        # 2. A visitor in New York
        self.step = '2'
        visitor = self.person('visitor', 'America/New_York')
        visitor.goto('/')
        visitor.see('start')
        with visitor.page.expect_response('**/api/slots') as slots:
            visitor.press(visitor.page.locator('main a[href="/book/"]'))
        times = slots.value.json()['times']
        vp = visitor.page
        vp.locator('.times button').first.wait_for()
        visitor.see('book-empty')
        days = []
        for iso in times:
            day = datetime.fromisoformat(iso.replace('Z', '+00:00')).astimezone(NEW_YORK).date()
            if day not in days:
                days.append(day)
        vp.select_option('#day', days[1].isoformat())
        of_day = [iso for iso in times if datetime.fromisoformat(iso.replace('Z', '+00:00')).astimezone(NEW_YORK).date() == days[1]]
        buttons = vp.locator('.times button')
        wrong = []
        for i, iso in enumerate(of_day):
            m = datetime.fromisoformat(iso.replace('Z', '+00:00'))
            shown = plain(buttons.nth(i).inner_text())
            for part in (clock(m, NEW_YORK, self.lang), clock(m, LAHORE, self.lang)):
                if part not in shown:
                    wrong.append(f'{iso}: "{shown}" lacks "{part}"')
        self.check('every time offered shows New York and Lahore correctly', buttons.count() == len(of_day) and not wrong, str(wrong[:2]))
        chosen = datetime.fromisoformat(of_day[0].replace('Z', '+00:00'))
        visitor.press(buttons.nth(0))
        vp.select_option('[name=matter]', 'property')
        vp.select_option('[name=mode]', 'online')
        for field, value in [('name', visitor_name), ('phone', '+1 212 555 0147'), ('email', 'visitor@example.com'), ('place', 'New York, USA'),
                             ('other_party', other_name), ('summary', 'Invented test matter about a plot of land.')]:
            vp.fill(f'[name={field}]', value)
        visitor.press('[name=consent]')
        visitor.see('book-filled')
        visitor.press('main form button[type=submit]')
        vp.locator('main dl').wait_for()
        sent = plain(vp.locator('main dl').inner_text())
        self.check('the sent page shows their time and Lahore time',
                   clock(chosen, NEW_YORK, self.lang) in sent and clock(chosen, LAHORE, self.lang) in sent, sent)
        visitor.see('book-sent')
        reference = plain(vp.locator('main dl .ltr').first.inner_text())
        visitor.refused_is('2')

        # 3. The office sees and accepts
        self.step = '3'
        office.section('bookings')
        card = page.locator('article.card').filter(has_text=visitor_name)
        card.wait_for()
        office.see('booking-request')
        hint = card.locator('.notice.conflict')
        self.check('a conflict hint names the existing client', hint.count() == 1 and other_name in hint.inner_text())
        facts = [plain(x) for x in card.locator('dd').all_inner_texts()]
        self.check('office Lahore time matches what the visitor saw', clock(chosen, LAHORE, self.lang) in facts[0]
                   and str(chosen.astimezone(LAHORE).day) in facts[0], facts[0])
        self.check("office 'time for them' matches the visitor's time", clock(chosen, NEW_YORK, self.lang) in facts[1]
                   and str(chosen.astimezone(NEW_YORK).day) in facts[1], facts[1])
        self.check('the reference is the same', reference in card.inner_text())
        office.press(card.locator('button', has_text=re.compile(f"^{self.w('accept')}$")))
        page.fill('dialog[open] [name=fee]', '5000')
        page.fill('dialog[open] [name=office_note]', secret_booking)
        office.see('accept-dialog')
        office.submit_dialog()
        link = office.one_time_link('accept-link')
        self.check('accepting gives a one-time link', '/set-password/' in link and '#' in link, link)
        office.refused_is('3')

        # 4. The client pays
        self.step = '4'
        client = self.a = self.person('client A', 'America/New_York')
        cp = client.page
        cp.goto(link)
        cp.locator('main h1').wait_for()
        first_lang = cp.locator('html').get_attribute('lang')
        self.check("the link the office sends opens in the client's language", first_lang == self.lang, f'opened in {first_lang}')
        client.language()
        client.see('client-set-password')
        self.check('the token leaves the address bar', '#' not in cp.url)
        cp.fill('[name=password]', PASSWORD)
        cp.fill('[name=again]', PASSWORD)
        client.press('main form button[type=submit]')
        cp.wait_for_url('**/portal/')
        client.language()
        cp.locator('article.panel').wait_for()
        cp.wait_for_load_state('networkidle')
        body = client.text()
        self.check('the client sees the fee and how to pay', '5,000' in body and ('Test Bank' if self.lang == 'en' else 'ٹیسٹ بینک') in body)
        client.see('portal-fee-due')

        receipt = self.tmp / f'receipt-{self.lang}.jpg'
        client.page.screenshot(path=str(receipt), type='jpeg', quality=70)
        client.upload(cp.locator('article.panel button', has_text=self.w('upload_receipt')), receipt)
        cp.locator('article.panel .tag.info').wait_for()
        cp.wait_for_load_state('networkidle')
        client.see('portal-receipt-sent')

        office.section('today')
        self.check('the receipt waits on the Today page', page.get_by_text(self.w('open_receipt')).count() == 1)
        office.see('today-receipt')
        office.section('fees')
        got = office.download(office.button('open_receipt'))
        self.check('the office opens the receipt and it is the same file', got == receipt.read_bytes(), f'{len(got)} bytes')
        office.see('fees-to-check')
        office.press(office.button('return'))
        note = 'The amount cannot be read. Please send a clearer picture.'
        page.fill('dialog[open] [name=note]', note)
        office.submit_dialog()
        page.locator('dialog[open]').wait_for(state='detached')
        page.wait_for_load_state('networkidle')

        cp.reload()
        cp.locator('article.panel').wait_for()
        cp.wait_for_load_state('networkidle')
        self.check("the client sees the office's note", note in client.text())
        client.see('portal-receipt-returned')
        second = self.tmp / f'receipt2-{self.lang}.jpg'
        cp.screenshot(path=str(second), type='jpeg', quality=80)
        client.upload(cp.locator('article.panel button', has_text=self.w('upload_receipt')), second)
        cp.locator('article.panel .tag.info').wait_for()
        cp.wait_for_load_state('networkidle')
        client.see('portal-receipt-again')

        office.section('today')
        office.press(office.button('mark_paid'))
        office.see('mark-paid-confirm')
        office.confirm()
        page.locator('main button', has_text=self.w('mark_paid')).wait_for(state='detached')
        cp.reload()
        cp.locator('#h-consults + div .tag').wait_for()
        cp.wait_for_load_state('networkidle')
        status = plain(cp.locator('#h-consults + div .tag').first.inner_text())
        self.check("the client's consultation shows as confirmed", status == self.w('confirmed'), status)
        client.see('portal-confirmed')
        client.refused_is('4')
        office.refused_is('4')

        # 5. A case
        self.step = '5'
        tomorrow = (datetime.now(LAHORE) + timedelta(days=1)).date().isoformat()
        title = 'Test v. Sample (invented land suit)'
        update = 'Written statement filed today. Invented update.'
        office.section('cases')
        office.press(office.button('add_case'))
        option = page.locator('dialog[open] [name=client_id] option', has_text=visitor_name).get_attribute('value')
        page.select_option('dialog[open] [name=client_id]', option)
        for field, value in [('title', title), ('court', 'Civil Court, Lahore (test)'), ('case_no', 'CS 123/2026'), ('stage', 'Evidence'),
                             ('next_hearing', tomorrow), ('hearing_note', 'Bring the original sale deed.'), ('office_note', secret_case)]:
            page.fill(f'dialog[open] [name={field}]', value)
        office.see('case-form')
        office.submit_dialog()
        page.locator('.panel.private').wait_for()
        page.fill('main textarea', update)
        office.press(office.button('post'))
        page.get_by_text(update).wait_for()
        page.wait_for_load_state('networkidle')
        office.see('case-office')
        case_hash = page.url.split('#')[1]

        answers = []
        cp.on('response', lambda r: '/api/' in r.url and 'json' in r.headers.get('content-type', '') and answers.append(r))
        cp.reload()
        cp.locator('details.case summary').wait_for()
        cp.wait_for_load_state('networkidle')
        self.check('the next date says the hearing is tomorrow', self.w('tomorrow') in plain(cp.locator('.panel.next').inner_text()))
        client.press('details.case summary')
        cp.get_by_text(update).wait_for()
        cp.wait_for_load_state('networkidle')
        body = client.text()
        self.check('the client sees the case, the hearing note and the update', title in body and 'original sale deed' in body and update in body)
        everything = body + cp.content() + ''.join(r.text() for r in answers)
        self.check('the client never receives the private notes', 'SECRET-' not in everything)
        client.see('portal-case')

        pdf = self.tmp / f'paper-{self.lang}.pdf'
        pdf.write_bytes(b'%PDF-1.4\n% invented test paper\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n' + os.urandom(3_500_000) + b'\n%%EOF\n')
        client.upload(cp.locator('details.case button', has_text=self.w('add_to_case')), pdf)
        cp.locator('details.case .upload .notice.success').wait_for(timeout=30000)
        cp.locator('details.case li', has_text=pdf.name).wait_for()
        cp.wait_for_load_state('networkidle')
        client.see('portal-pdf-sent')
        office.section('today')
        office.section('cases')
        office.press(page.locator(f'main a[href="#{case_hash}"]'))
        row = page.locator('main li', has_text=pdf.name)
        row.wait_for()
        office.see('case-with-pdf')
        got = office.download(row.locator('a.btn'))
        self.check('the office downloads the PDF byte for byte (two parts)', got == pdf.read_bytes(), f'{len(got)} of {pdf.stat().st_size}')
        file_path = row.locator('a.btn').get_attribute('href')
        client.refused_is('5')
        office.refused_is('5')

        # 6. Leads from the Register backup
        self.step = '6'
        today = datetime.now(LAHORE).date()
        leads = []
        for i, (name, status_, platform, issue) in enumerate([
                ('Bilal Test Ahmed', 'new', 'Facebook', 'Criminal / FIR'), ('Sana Test Iqbal', 'booked', 'TikTok', 'Family'),
                ('کامران آزمائشی', 'active', 'WhatsApp', 'Property / Land'), ('Usman Test Raza', 'won', 'Referral', 'Civil Litigation'),
                ('Hina Test Shah', 'not', 'Walk-in', 'Other')]):
            leads.append({'id': f'Ltest{i}{self.lang}', 'name': name, 'phone': f'0301 555010{i + 2}', 'platform': platform, 'issue': issue,
                          'status': status_, 'dateContacted': str(today - timedelta(days=10 - i)), 'followup': str(today + timedelta(days=i - 2)) if i < 4 else '',
                          'nextAction': f'Call back about item {i}', 'notes': [{'ts': '01 Dec, 10:30', 'text': f'Invented note {i}, "quoted", اردو'}] if i % 2 == 0 else []})
        backup = self.tmp / f'register-backup-{self.lang}.json'
        backup.write_text(json.dumps(leads, ensure_ascii=False, indent=2))
        office.section('leads')
        office.see('leads-empty')
        office.upload(page.locator('label[for=lead-file]'), backup)
        page.locator('dialog[open]').wait_for()
        office.see('import-confirm')
        office.confirm()
        page.locator('dialog[open] .check-list').wait_for()
        office.see('import-done')
        office.press('dialog[open] button.close')
        self.check('five leads are listed', page.locator('.entry').count() == 5)
        office.see('leads-list')
        exported = json.loads(office.download(office.button('json')))
        by_id = lambda rows: sorted(rows, key=lambda r: r['id'])
        self.check('the export equals the import', by_id(exported) == by_id(leads),
                   str([(a, b) for a, b in zip(by_id(exported), by_id(leads)) if a != b][:1]))
        page.fill('main input[type=search]', 'Sana Test')
        self.check('search finds one lead', page.locator('.entry').count() == 1 and 'Sana Test Iqbal' in page.locator('.entry').inner_text())
        office.press('.entry > button')
        page.locator('.entry-body select').wait_for()
        office.see('lead-open')
        with page.expect_response(lambda r: r.request.method == 'PUT' and '/api/office/leads/' in r.url):
            page.select_option('.entry-body select', 'done')
        page.wait_for_load_state('networkidle')
        page.reload()
        page.locator('.entry').first.wait_for()
        page.fill('main input[type=search]', 'Sana Test')
        office.press('.entry > button')
        self.check('the changed status is kept', page.locator('.entry-body select').input_value() == 'done')
        office.press(office.button('make', '.entry-body'))
        self.check('make client fills in name and phone', page.input_value('dialog[open] [name=name]') == 'Sana Test Iqbal'
                   and page.input_value('dialog[open] [name=phone]') == '0301 5550103')
        page.select_option('dialog[open] [name=lang]', self.lang)
        office.see('make-client')
        office.submit_dialog()
        link_b = office.one_time_link('make-client-link')
        page.wait_for_load_state('networkidle')
        office.see('client-b-page')
        office.refused_is('6')

        # 7. A second client
        self.step = '7'
        b = self.person('client B')
        bp = b.page
        bp.goto(link_b)
        bp.locator('main h1').wait_for()
        b.language()
        bp.fill('[name=password]', PASSWORD)
        bp.fill('[name=again]', PASSWORD)
        b.press('main form button[type=submit]')
        bp.wait_for_url('**/portal/')
        bp.context.clear_cookies()
        b.goto('/sign-in/')
        b.see('sign-in')
        bp.fill('[name=login]', '0301 5550103')
        bp.fill('[name=password]', PASSWORD)
        b.press('main form button[type=submit]')
        bp.wait_for_url('**/portal/')
        b.language()
        bp.locator('#h-consults + div .empty').wait_for()
        bp.wait_for_load_state('networkidle')
        body = b.text()
        leaked = [x for x in (visitor_name, 'Test v. Sample', '5,000', pdf.name, receipt.name, update, 'CS 123', other_name, 'SECRET-') if x in body]
        self.check('the second client signs in with their number and sees nothing of the first', 'Sana Test Iqbal' in body and not leaked, str(leaked))
        b.see('portal-b-empty')
        b.refused_is('7')
        answer = bp.goto(BASE + file_path)
        self.check("opening the first client's file gives not found", answer.status == 404 and 'not_found' in answer.text(), f'{answer.status}')
        b.errors = []
        b.refused_is('7', (404, file_path))
        bp.goto(BASE + '/office/')
        bp.wait_for_url('**/portal/')
        bp.locator('#h-consults + div .empty').wait_for()
        self.check('opening /office/ sends them to their portal', bp.url.endswith('/portal/'), bp.url)
        b.see('portal-b-from-office')
        b.refused_is('7')

        # 8. The office disables the first client
        self.step = '8'
        cp.reload()
        cp.locator('details.case summary').wait_for()
        cp.wait_for_load_state('networkidle')
        office.section('clients')
        office.press(page.locator('main a.row', has_text=visitor_name))
        page.locator('main h1', has_text=visitor_name).wait_for()
        page.wait_for_load_state('networkidle')
        office.see('client-a-page')
        office.press(office.button('disable'))
        office.confirm()
        page.locator('main .tag.bad').wait_for()
        office.see('client-a-disabled')
        client.refused = []
        # The most ordinary next click: a download link
        client.press(cp.locator('#h-docs + div li a').first)
        try:
            cp.wait_for_url('**/sign-in/**', timeout=6000)
            cp.locator('main h1').wait_for()
            ended = True
        except Exception:
            ended = False
        self.check("the disabled client's next click (Download) ends at the sign-in page", ended, cp.url)
        if ended:
            client.language()
            client.see('disabled-sign-in')
        cp.goto(BASE + '/portal/')
        cp.wait_for_url('**/sign-in/**')
        self.check('their portal now leads to sign-in', '/sign-in/' in cp.url, cp.url)
        cp.locator('main form').wait_for()
        cp.fill('[name=login]', '+1 212 555 0147')
        cp.fill('[name=password]', PASSWORD)
        client.press('main form button[type=submit]')
        cp.locator('main .notice.error:visible').wait_for()
        self.check('they cannot sign in again', '/sign-in/' in cp.url)
        client.see('disabled-refused')
        client.refused_is('8', (401, '/api/'), (403, '/api/sign-in'))
        office.refused_is('8')

        # 9. Sign out, back, reload
        self.step = '9'
        office.section('clients')
        for person, private, label in [(office, visitor_name, 'office'), (b, 'Sana Test Iqbal', 'client B')]:
            p = person.page
            if person is b:
                p.locator('#h-consults + div .empty').wait_for()
            self.check(f'{label} has private data on screen before signing out', private in person.text())
            person.press(person.button('sign_out', 'header'))
            p.wait_for_url('**/sign-in/**')
            p.locator('main form').wait_for()
            p.go_back(wait_until='commit')
            p.wait_for_timeout(700)
            self.check(f'{label}: back shows no private data', private not in person.text(), p.url)
            p.reload()
            p.wait_for_url('**/sign-in/**')
            p.locator('main form').wait_for()
            self.check(f'{label}: back then reload shows no private data', private not in person.text(), p.url)
            person.see(f'after-sign-out-{label.replace(" ", "-")}')
            person.refused_is('9', (401, '/api/'))


def main():
    SHOTS.mkdir(parents=True, exist_ok=True)
    for old in SHOTS.glob('*.png'):
        old.unlink()
    tmp = Path(tempfile.mkdtemp(prefix='journey-'))
    try:
        with sync_playwright() as pw:
            # The back/forward cache is left on, as in a real phone, so the back button is tested honestly.
            browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'],
                                         ignore_default_args=['--disable-back-forward-cache'])
            for lang, phone in (('en', True), ('ur', False)):
                run = Run(browser, lang, phone, tmp)
                server = Server()
                try:
                    with server:
                        try:
                            run.story()
                        except Exception as e:
                            where = traceback.extract_tb(e.__traceback__)
                            line = next((f.lineno for f in reversed(where) if f.filename == __file__), 0)
                            check(lang, f'{run.step} the story ran to the end', False, f'line {line}: {str(e)[:500]}')
                            for i, p in enumerate(run.people):
                                p.page.screenshot(path=str(SHOTS / f'{lang}-99-stopped-{i}.png'))
                        finally:
                            for p in run.people:
                                if p.errors:
                                    check(lang, f'console of {p.who}', False, str(p.errors))
                                p.context.close()
                except RuntimeError as e:
                    check(lang, 'server', False, str(e))
                crashed = [x for x in getattr(server, 'output', '').splitlines() if re.search(r'Error|^\s+at ', x)]
                check(lang, 'the server logged no errors', not crashed, ' | '.join(crashed[:4]))
            browser.close()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    failed = results.count(False)
    print(f'{len(results) - failed} passed, {failed} failed. Screenshots: {SHOTS}')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
