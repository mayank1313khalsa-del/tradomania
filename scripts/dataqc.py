"""Market data checks for the engine (docs/engine/CALC_SPEC.md and the Trust Centre).

Every chart the engine fetches goes through `parse_intraday`, which turns Yahoo's raw arrays into
sessions of completed 5-minute bars and says what it found: duplicates, bars out of order, bars from
the future, bars outside the session, the bar still forming, impossible prices, missing slots,
suspicious one-bar spikes and stale data. `check_daily` looks for splits and bonuses in the daily
closes and for a gap between the daily and the intraday close. `cross_check` compares two providers.

A symbol whose data fails a hard check is quarantined: it stays on the page with the reason, and the
engine takes no decision on it until a later run finds the data clean again (recovery). Nothing here
repairs or invents a price: a bad bar is dropped, a suspicious one is flagged, a real market shock
(a big move that holds, on volume) is kept as it is.

Plain Python, no numpy.
"""
import datetime as dt
import math

NSE_OPEN, NSE_CLOSE = 555, 930          # 9:15 and 15:30 IST, minutes after midnight
SLOT = 5
FULL = {"india": 75, "crypto": 288}
STALE_MIN = {"india": 25, "crypto": 15}
HARD = {"currency", "symbol", "future_heavy", "split_in_window", "no_data", "cross_provider"}


def _issue(rep, code, n=1, detail=None):
    if n <= 0:
        return
    for it in rep["issues"]:
        if it["code"] == code:
            it["n"] += n
            if detail and len(it["examples"]) < 3:
                it["examples"].append(detail)
            return
    rep["issues"].append({"code": code, "n": n, "examples": [detail] if detail else []})


def parse_intraday(res, tz, market, now_utc, want_symbol=None, want_currency=None):
    """Raw Yahoo chart result -> (days, report).

    days: [{"d": "YYYY-MM-DD", "t": [minute of day], "b": [[o, h, l, c]], "v": [volume]}], completed
    bars only, in order. report: {"status", "issues", "bars", "sessions", "full", "missing", "last_end",
    "age_min", "partial"}. now_utc: an aware datetime."""
    rep = {"status": "ok", "issues": [], "bars": 0, "sessions": 0, "full": 0, "missing": 0, "partial": None,
           "last_end": None, "age_min": None}
    if not res:
        _issue(rep, "no_data")
        rep["status"] = "quarantine"
        return [], rep
    meta = res.get("meta") or {}
    if want_currency and meta.get("currency") and meta.get("currency") != want_currency:
        _issue(rep, "currency", 1, "%s, expected %s" % (meta.get("currency"), want_currency))
    if want_symbol and meta.get("symbol") and meta.get("symbol").upper() != want_symbol.upper():
        _issue(rep, "symbol", 1, "%s, expected %s" % (meta.get("symbol"), want_symbol))
    ts = res.get("timestamp") or []
    q = ((res.get("indicators") or {}).get("quote") or [{}])[0]
    O, H, L, C, V = (q.get(k) or [] for k in ("open", "high", "low", "close", "volume"))
    now_s = now_utc.timestamp()
    seen = {}
    rows = []
    for i, t in enumerate(ts):
        if i >= len(C):
            break
        o, h, l, c = (O[i] if i < len(O) else None), (H[i] if i < len(H) else None), (L[i] if i < len(L) else None), C[i]
        if None in (o, h, l, c):
            _issue(rep, "missing_values")
            continue
        if t > now_s + 60:
            _issue(rep, "future", 1, dt.datetime.fromtimestamp(t, tz).isoformat(timespec="minutes"))
            continue
        slot = int(t // 300 * 300)
        v = int(V[i] or 0) if i < len(V) and V[i] is not None else 0
        partial = t % 300 != 0 or slot + 300 > now_s     # Yahoo stamps the bar still forming with the time now
        if slot in seen:
            _issue(rep, "duplicate")
            j = seen[slot]
            po, ph, pl, pc, pv, pp = rows[j][1:]
            rows[j] = (slot, po, max(ph, h), min(pl, l), c, pv + v if partial else max(pv, v), partial or pp)
            continue
        seen[slot] = len(rows)
        rows.append((slot, o, h, l, c, v, partial))
    if any(rows[k][0] < rows[k - 1][0] for k in range(1, len(rows))):
        _issue(rep, "out_of_order", sum(1 for k in range(1, len(rows)) if rows[k][0] < rows[k - 1][0]))
        rows.sort(key=lambda r: r[0])
    days = {}
    last_end = None
    for slot, o, h, l, c, v, partial in rows:
        w = dt.datetime.fromtimestamp(slot, tz)
        m = w.hour * 60 + w.minute
        if market == "india" and m == NSE_CLOSE:
            continue                                     # Yahoo's 3:30 PM closing print, not a 5-minute bar
        if market == "india" and not (NSE_OPEN <= m < NSE_CLOSE):
            _issue(rep, "outside_session", 1, w.strftime("%Y-%m-%d %H:%M"))
            continue
        if not (o > 0 and h > 0 and l > 0 and c > 0) or l > min(o, c) + 1e-12 or h < max(o, c) - 1e-12 or l > h:
            _issue(rep, "impossible_ohlc", 1, "%s o%s h%s l%s c%s" % (w.strftime("%m-%d %H:%M"), o, h, l, c))
            continue
        if partial:
            rep["partial"] = {"d": w.strftime("%Y-%m-%d"), "t": m, "b": [o, h, l, c]}
            continue
        d = days.setdefault(w.strftime("%Y-%m-%d"), {"d": w.strftime("%Y-%m-%d"), "t": [], "b": [], "v": []})
        d["t"].append(m)
        d["b"].append([o, h, l, c])
        d["v"].append(v)
        last_end = slot + 300
    out = [days[k] for k in sorted(days)]
    full_n = FULL[market]
    for d in out:
        rep["bars"] += len(d["b"])
        if len(d["b"]) >= full_n - 1:
            rep["full"] += 1
        first = NSE_OPEN if market == "india" else 0
        exp_slots = set(range(first, (NSE_CLOSE if market == "india" else 1440), SLOT))
        have = set(d["t"])
        if d is not out[-1]:
            miss = len([s for s in exp_slots if s not in have and s >= min(have)])
            rep["missing"] += miss
    rep["sessions"] = len(out)
    if rep["missing"]:
        _issue(rep, "missing_slots", rep["missing"])
    spikes(out, rep)
    if last_end:
        rep["last_end"] = int(last_end)
        rep["age_min"] = round((now_s - last_end) / 60.0, 1)
    if rep["full"] < 15:
        _issue(rep, "few_sessions", 1, "%d complete sessions" % rep["full"])
    rep["status"] = status_of(rep)
    return out, rep


def spikes(days, rep):
    """One-bar moves over max(8 standard deviations, 5%) that reverse on the next bar without unusual
    volume look like bad ticks: flagged. Moves that hold, or come on volume, are real shocks: kept."""
    rets = []
    for d in days:
        for i in range(1, len(d["b"])):
            pc = d["b"][i - 1][3]
            rets.append(math.log(d["b"][i][3] / pc))
    if len(rets) < 30:
        return
    m = sum(rets) / len(rets)
    sd = math.sqrt(sum((r - m) ** 2 for r in rets) / (len(rets) - 1))
    lim = max(8 * sd, 0.05)
    shocks = flagged = 0
    for d in days:
        vols = sorted(d["v"])
        med_v = vols[len(vols) // 2] if vols else 0
        b = d["b"]
        for i in range(1, len(b)):
            r = math.log(b[i][3] / b[i - 1][3])
            if abs(r) <= lim:
                continue
            back = math.log(b[i + 1][3] / b[i][3]) if i + 1 < len(b) else 0.0
            reverts = i + 1 < len(b) and back * r < 0 and abs(back) >= 0.8 * abs(r)
            heavy = med_v > 0 and d["v"][i] >= 3 * med_v
            if reverts and not heavy:
                flagged += 1
                rep.setdefault("spike_days", []).append(d["d"])
                _issue(rep, "spike_reverted", 1, "%s %s %+.1f%%" % (d["d"], d["t"][i], r * 100))
            else:
                shocks += 1
    if shocks:
        _issue(rep, "shock_kept", shocks)
    rep["spikes"] = flagged


def check_daily(D_rows, intraday_days, rep):
    """D_rows: [(date, close)] daily, oldest first. Flags a likely split or bonus (a one-day ratio near
    1/2, 1/3, 1/4, 1/5, 1/10 or their inverses) inside the intraday window, which would mix prices
    from before and after it, and a gap between the daily close and the intraday close of the same day."""
    if not D_rows:
        return rep
    first_intraday = intraday_days[0]["d"] if intraday_days else None
    factors = [2, 3, 4, 5, 10, 1.5, 1.25]
    for k in range(1, len(D_rows)):
        d, c = D_rows[k]
        pc = D_rows[k - 1][1]
        if not (c and pc):
            continue
        ratio = pc / c
        for f in factors:
            for x in (f, 1.0 / f):
                if abs(ratio / x - 1) < 0.03 and abs(math.log(ratio)) > 0.2:
                    inside = first_intraday is not None and d >= first_intraday
                    _issue(rep, "split_in_window" if inside else "split_before_window", 1, "%s ratio %.3f" % (d, ratio))
    by_day = dict(D_rows)
    for day in intraday_days[-5:]:
        dc = by_day.get(day["d"])
        if dc and day["b"] and len(day["b"]) >= FULL["india"] - 1:
            ic = day["b"][-1][3]
            if abs(ic / dc - 1) > 0.02:
                _issue(rep, "daily_mismatch", 1, "%s intraday %.2f daily %.2f" % (day["d"], ic, dc))
    rep["status"] = status_of(rep)
    return rep


def cross_check(rep, ours, theirs, label, warn_pct=1.0, hard_pct=3.0):
    """Compare our last price with a second provider's. Above warn_pct: a warning. Above hard_pct:
    quarantine, since one of the two is wrong or they are not the same instrument."""
    if not (ours and theirs):
        return rep
    diff = (ours / theirs - 1) * 100
    rep["cross"] = {"vs": label, "diff_pct": round(diff, 3)}
    if abs(diff) > hard_pct:
        _issue(rep, "cross_provider", 1, "%s differs by %.2f%%" % (label, diff))
    elif abs(diff) > warn_pct:
        _issue(rep, "cross_provider_warn", 1, "%s differs by %.2f%%" % (label, diff))
    rep["status"] = status_of(rep)
    return rep


def stale(rep, market, is_open):
    """While the market is open, the newest completed bar must be recent."""
    if is_open and rep.get("age_min") is not None and rep["age_min"] > STALE_MIN[market]:
        _issue(rep, "stale", 1, "%.0f min old" % rep["age_min"])
        rep["status"] = status_of(rep)
    return rep


def status_of(rep):
    codes = {i["code"] for i in rep["issues"]}
    if codes & HARD:
        return "quarantine"
    if any(i["code"] == "future" and i["n"] > 3 for i in rep["issues"]):
        return "quarantine"
    if codes & {"spike_reverted", "stale", "impossible_ohlc", "duplicate", "out_of_order", "daily_mismatch",
                "few_sessions", "cross_provider_warn", "outside_session", "split_before_window"}:
        return "warn"
    return "ok"


def quarantine_ledger(prev, reports, now_iso):
    """Track quarantine across runs: when a symbol enters, how long it stays, and when it recovers.
    prev: {sym: {"since", "reason"}} from the last run. Returns (current, incidents)."""
    cur, incidents = {}, []
    for sym, rep in reports.items():
        if rep.get("status") == "quarantine":
            reason = ", ".join(i["code"] for i in rep["issues"] if i["code"] in HARD) or "data"
            cur[sym] = prev.get(sym) or {"since": now_iso, "reason": reason}
            if sym not in prev:
                incidents.append({"at": now_iso, "sym": sym, "kind": "quarantine", "text": "%s quarantined: %s" % (sym, reason)})
        elif sym in prev:
            incidents.append({"at": now_iso, "sym": sym, "kind": "recovered",
                              "text": "%s recovered (quarantined since %s)" % (sym, prev[sym]["since"])})
    return cur, incidents
