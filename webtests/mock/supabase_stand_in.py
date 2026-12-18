# A local stand-in for the parts of Supabase that Tradomania's cloud accounts use, for browser tests on
# one machine: Auth (an emailed code, here always 123456, and the link's tokens), the two tables
# (read by user, as row-level security does), and the two Edge Functions, which run the real request
# code (supabase/functions/_shared/service.js) under jsc or node. Prices: Binance's public market-data
# host for crypto, the site's own data/market.json for NSE. Nothing is stored on disk.
#   python3 -I webtests/mock/supabase_stand_in.py 8790
# then serve site/ with a config.js whose supabaseUrl is http://127.0.0.1:8790 (docs/TESTING.md).
# Trigger the price worker (what pg_cron does every minute):
#   curl -X POST -H 'x-worker-secret: local' http://127.0.0.1:8790/functions/v1/prices
import http.server, json, os, subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request, uuid

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc'
CODE = '123456'
LOCK = threading.Lock()
DB = {'accounts': {}, 'audit': [], 'quotes': {}}
USERS, TOKENS, REFRESH = {}, {}, {}
PRICE_CACHE = {'at': 0, 'crypto': None}
OVERRIDE = {}   # test hook: POST /test/price {"sym": "BTC", "price": 40000} moves the stand-in's crypto quote


def run_js(payload):
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
        json.dump(payload, f)
        path = f.name
    try:
        fn = os.path.join(ROOT, 'webtests', 'mock', 'fn.js')
        cmd = [JSC, '-m', fn, '--', path] if os.path.exists(JSC) else ['node', fn, path]
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=60, cwd=ROOT)
        if out.returncode != 0:
            raise RuntimeError(out.stderr or out.stdout)
        return json.loads(out.stdout.strip().splitlines()[-1])
    finally:
        os.unlink(path)


def crypto_prices():
    if PRICE_CACHE['crypto'] and time.time() - PRICE_CACHE['at'] < 5:
        return with_override(PRICE_CACHE['crypto'])
    with open(os.path.join(ROOT, 'site', 'data', 'market.json')) as f:
        coins = [c['sym'] for c in json.load(f).get('crypto', []) if c['sym'].isalnum()]
    url = 'https://data-api.binance.vision/api/v3/ticker/bookTicker?symbols=' + urllib.parse.quote(json.dumps([c + 'USDT' for c in coins], separators=(',', ':')))
    quotes, now = {}, int(time.time() * 1000)
    try:
        with urllib.request.urlopen(url, timeout=10) as r:
            for b in json.load(r):
                bid, ask = float(b['bidPrice']), float(b['askPrice'])
                if bid > 0 and ask >= bid:
                    quotes[b['symbol'][:-4]] = {'price': (bid + ask) / 2, 'bid': bid, 'ask': ask, 'bidQty': float(b['bidQty']), 'askQty': float(b['askQty']), 'ts': now, 'src': 'binance-rest', 'cur': 'USDT'}
        res = {'quotes': quotes}
    except Exception as e:
        res = {'quotes': {}, 'problem': 'Binance: %s' % e}
    PRICE_CACHE.update(at=time.time(), crypto=res)
    return with_override(res)


def with_override(res):
    q = dict(res['quotes'])
    for sym, px in OVERRIDE.items():
        q[sym] = {'price': px, 'bid': px, 'ask': px, 'bidQty': 1e9, 'askQty': 1e9, 'ts': int(time.time() * 1000), 'src': 'binance-rest', 'cur': 'USDT'}
    return {**res, 'quotes': q}


def india_prices():
    with open(os.path.join(ROOT, 'site', 'data', 'market.json')) as f:
        m = json.load(f)
    quotes, liq = {}, {}
    for x in m.get('stocks', []):
        if x.get('price', 0) > 0:
            quotes[x['sym']] = {'price': x['price'], 'ts': (x.get('time') or m['built_at']) * 1000, 'src': 'engine-yahoo', 'cur': 'INR', 'delayed': True}
            if x.get('vol', 0) > 0:
                liq[x['sym']] = {'avg5mValue': x['vol'] * x['price'] / 75}
    day = max([s.get('day', '') for s in m.get('stocks', [])] or [''])
    return {'quotes': quotes, 'liq': liq, 'dataDay': day or None, 'built': m['built_at'] * 1000}


def session_for(uid):
    tok, ref = 'tok-' + uuid.uuid4().hex, 'ref-' + uuid.uuid4().hex
    TOKENS[tok], REFRESH[ref] = uid, uid
    email = next(e for e, i in USERS.items() if i == uid)
    return {'access_token': tok, 'refresh_token': ref, 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time()) + 3600, 'user': {'id': uid, 'email': email}}


class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *a):
        sys.stderr.write('%s %s\n' % (self.command, self.path.split('?')[0]))

    def send(self, status, body=None):
        data = b'' if body is None else json.dumps(body).encode()
        self.send_response(status)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type, x-worker-secret')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        if body is not None:
            self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send(200, {})

    def user(self):
        return TOKENS.get(self.headers.get('Authorization', '').replace('Bearer ', ''))

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return json.loads(self.rfile.read(n) or b'{}') if n else {}

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        uid = self.user()
        if u.path == '/auth/v1/user':
            return self.send(200, session_for(uid)['user']) if uid else self.send(401, {'msg': 'invalid token'})
        if not uid:
            return self.send(401, {'message': 'JWT expired'})
        cols = q.get('select', ['*'])[0].split(',')
        with LOCK:
            if u.path == '/rest/v1/paper_accounts':
                rows = [r for r in DB['accounts'].values() if r['user_id'] == uid]
                if 'market' in q:
                    want = q['market'][0].replace('in.(', '').rstrip(')').split(',')
                    rows = [r for r in rows if r['market'] in want]
                return self.send(200, [{c: r.get(c) for c in cols} for r in rows])
            if u.path == '/rest/v1/paper_audit':
                rows = [r for r in DB['audit'] if r['user_id'] == uid and (q.get('by_worker') != ['eq.true'] or r['by_worker'])]
                if 'created_at' in q:
                    rows = [r for r in rows if r['created_at'] > q['created_at'][0][3:]]
                return self.send(200, [{c: r.get(c) for c in cols} for r in rows][:50])
        self.send(404, {'message': 'not here'})

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        b = self.body()
        if u.path == '/auth/v1/otp':
            email = str(b.get('email', '')).lower()
            if '@' not in email:
                return self.send(400, {'msg': 'Unable to validate email address: invalid format'})
            USERS.setdefault(email, str(uuid.uuid4()))
            sys.stderr.write('  sign-in code for %s: %s\n' % (email, CODE))
            return self.send(200, {})
        if u.path == '/auth/v1/verify':
            email = str(b.get('email', '')).lower()
            if b.get('token') != CODE or email not in USERS:
                return self.send(403, {'code': 403, 'error_code': 'otp_expired', 'msg': 'Token has expired or is invalid'})
            return self.send(200, session_for(USERS[email]))
        if u.path == '/auth/v1/token':
            uid = REFRESH.pop(b.get('refresh_token'), None)
            return self.send(200, session_for(uid)) if uid else self.send(400, {'msg': 'Invalid Refresh Token'})
        if u.path == '/auth/v1/logout':
            TOKENS.pop(self.headers.get('Authorization', '').replace('Bearer ', ''), None)
            return self.send(204)
        if u.path == '/functions/v1/paper':
            uid = self.user()
            if not uid:
                return self.send(401, {'error': 'signIn'})
            with LOCK:
                market = b.get('market')
                prices = {'crypto': crypto_prices()} if market == 'crypto' else {'india': india_prices()}
                res = run_js({'kind': 'paper', 'userId': uid, 'body': b, 'db': DB, 'prices': prices})
                DB.update(res['db'])
            return self.send(res['out']['status'], res['out']['body'])
        if u.path == '/test/price':
            if b.get('price'):
                OVERRIDE[str(b.get('sym'))] = float(b['price'])
            else:
                OVERRIDE.pop(str(b.get('sym')), None)
            return self.send(200, {'override': OVERRIDE})
        if u.path == '/functions/v1/prices':
            if self.headers.get('x-worker-secret') != 'local':
                return self.send(403, {'error': 'forbidden'})
            with LOCK:
                res = run_js({'kind': 'worker', 'db': DB, 'prices': {'crypto': crypto_prices(), 'india': india_prices()}})
                DB.update(res['db'])
            return self.send(200, res['out']['body'])
        self.send(404, {'message': 'not here'})


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
    print('Supabase stand-in on http://127.0.0.1:%d (sign-in code %s)' % (port, CODE), flush=True)
    http.server.ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
