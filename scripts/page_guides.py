"""
"Cheapest country" guides: /cheapest/ and /cheapest/<slug>/, one per product family.

People search "ps5 cheapest in which country" and "which country has the cheapest iphone". These pages answer for the
whole family (every model and size), after Indian customs duty, from the same prices and rules as the rest of the site.
Every sentence with a figure is worked out from the prices, so a guide says "buy it in India" when that's the truth.
"""
import html as htmlmod
import os

# ids: the first one with a price in India leads the page. one / many: how sentences name the family.
GUIDES = [
    {"slug": "ps5", "name": "PS5", "one": "a PS5", "many": "PS5 consoles", "ids": ["ps5", "ps5-pro"]},
    {"slug": "iphone", "name": "iPhone", "one": "an iPhone", "many": "iPhones",
     "ids": ["iphone-17", "iphone-17e", "iphone-air", "iphone-18-pro", "iphone-18-pro-max", "iphone-duo"]},
    {"slug": "samsung-galaxy-z-fold", "name": "Galaxy Z Fold", "one": "a Samsung foldable", "many": "Samsung foldables",
     "ids": ["galaxy-z-fold8", "galaxy-z-flip8"]},
    {"slug": "dyson", "name": "Dyson", "one": "a Dyson", "many": "Dyson products",
     "ids": ["dyson-airwrap-co-anda2x", "dyson-supersonic-nural", "dyson-v8-cyclone"]},
]


def guide_url(g):
    return f"/cheapest/{g['slug']}/"


def guide_products(g, products):
    by_id = {p["id"]: p for p in products}
    return [by_id[i] for i in g["ids"] if i in by_id]


def of_models(n, total):
    """"both models" / "all 6 models" / "5 of 6 models"."""
    return f"{n} of {total} models" if n < total else "both models" if total == 2 else f"all {total} models"


def guide_link(pid):
    """Link from a product page to its family's guide, or ""."""
    g = next((g for g in GUIDES if pid in g["ids"]), None)
    return (f'<p><a href="{guide_url(g)}">Which country is cheapest to buy {htmlmod.escape(g["one"])}? Every model compared →</a></p>'
            if g else "")


def offers(u, p, v, fx):
    """Every country's price for one size, customs duty included, cheapest first."""
    one = dict(p, variants=[v])
    out = [f for cc in u.COUNTRIES if cc != "in" for f in [u.route_facts(one, cc, fx)] if f]
    for f in out:
        f["m"] = bool(v["p"][f["cc"]].get("m"))
    return sorted(out, key=lambda f: f["total"])


def listed(words):
    return " and ".join([", ".join(words[:-1]), words[-1]] if len(words) > 1 else words)


def guide_page(u, g, ps, fx, stamp):
    """(title, description, body, faq, one-line summary) of one guide."""
    e, inr = htmlmod.escape, lambda x: u.money("in", x)
    ps = [dict(p, name=p["name"].replace(" (PS5)", "")) for p in ps]      # "PlayStation 5 (PS5) (1TB (disc))" is hard to read
    lead_p = next((p for p in ps if not p.get("notInIndia") and "in" in p["variants"][0]["p"]), ps[0])
    ps = [lead_p] + [p for p in ps if p is not lead_p]
    firsts = [(p, p["variants"][0], o) for p in ps for o in [offers(u, p, p["variants"][0], fx)] if o]
    sizes = [(p, v, o) for p in ps for v in p["variants"][1:] for o in [offers(u, p, v, fx)] if o]
    lead_name = lead_p["name"]
    lead = offers(u, lead_p, lead_p["variants"][0], fx)
    top, sold = lead[0], [(p, o) for p, _, o in firsts if o[0]["in"]]
    saves = [(p, o) for p, o in sold if o[0]["save"] > 0]

    stay = bool(sold) and not saves        # sold in India and no cheaper anywhere: the answer is India

    # Which country wins, for how many of the models
    wins = {}
    for p, _, o in firsts:
        wins.setdefault(o[0]["cc"], []).append(p["name"])
    order = sorted(wins, key=lambda cc: (-len(wins[cc]), cc != top["cc"]))
    if len(firsts) == 1:
        answer = f"{u.upper_first(u.prose_name(top['cc']))} is the cheapest country to buy {g['one']}."
    elif len(order) == 1:
        answer = f"{u.upper_first(u.prose_name(order[0]))} is the cheapest country abroad for {'both' if len(firsts) == 2 else 'all ' + str(len(firsts))} {g['many']} we compare."
    else:
        answer = f"Abroad, the lowest prices for {g['many']} are in {listed([f'{u.prose_name(cc)} ({of_models(len(wins[cc]), len(firsts))})' for cc in order])}."
    if stay:
        none = "Neither" if len(sold) == 2 else "None"
        answer = ((f"India. {none} of the {len(sold)} {g['many']} we compare costs less abroad" if len(sold) > 1 else f"India. The {lead_name} doesn't cost less abroad")
                  + " once local tax, tourist refunds, card fees and customs duty are counted. " + answer)
    elif top["in"]:
        answer += (f" The {lead_name} {top['label']} costs about {inr(top['total'])} in {u.prose_name(top['cc'])} with everything counted, "
                   f"{u.compare_words(top['total'], top['in'])} than in India.")

    where = u.search_name(top["cc"])
    vs = f"{where} {inr(top['total'])} vs {inr(top['in'])} in India" if top["in"] else f"{where} {inr(top['total'])}"
    shown = "" if lead_name.startswith(g["name"]) and len(firsts) == 1 else f"{lead_name}: "
    title = (f"{g['name']} cheapest in which country? {'' if g['name'] in lead_name and g['slug'] == 'ps5' else shown}{vs}" if not stay else
             f"Is {g['name']} cheaper abroad than in India? {lead_name}: {vs}")
    desc = answer + " Every model compared in rupees, with customs duty."

    def country(p, cc):
        url = u.route_url(p["id"], cc) if cc in u.ROUTE_COUNTRIES else f"/p/{p['id']}/"
        return f'<a href="{e(url)}">{e(u.search_name(cc))}</a>'

    def model_row(p, v, o, hidden):
        f = o[0]
        gap = "Not sold in India" if not f["in"] else inr(f["save"]) if f["save"] > 0 else f"{inr(-f['save'])} more"
        return (f"<tr{' hidden' if hidden else ''}><td><a href=\"/p/{e(p['id'])}/\">{e(p['name'])}</a><br><small>{e(v['label'])}</small></td>"
                f"<td>{country(p, f['cc'])}{'*' if f['m'] else ''}</td><td class=\"n\">{e(inr(f['total']))}</td>"
                f"<td class=\"n\">{e(inr(f['in'])) if f['in'] else '—'}</td><td class=\"n\">{e(gap)}</td></tr>")
    models = ("<div class=\"scroll scroll--fit\"><table><tr><th>Model</th><th>Cheapest in</th><th class=\"n\">You pay</th><th class=\"n\">India</th>"
              "<th class=\"n\">You save</th></tr>" + "".join(model_row(*r, False) for r in firsts) + "".join(model_row(*r, True) for r in sizes)
              + "</table></div>")
    if sizes:
        models += f'\n<button class="btn more" type="button" data-more aria-expanded="false">{u.show_more(len(sizes), "size", "sizes")}</button>'

    # The lead product in every country
    ranking = ([f"<tr><td>India</td><td class=\"n\">{e(inr(top['in']))}</td><td class=\"n\">{e(inr(top['in']))}</td><td class=\"n\">—</td></tr>"] if top["in"] else [])
    ranking += [f"<tr><td>{country(lead_p, f['cc'])}{'*' if f['m'] else ''}{' ★' if f is top else ''}</td><td class=\"n\">{e(inr(f['total']))}</td>"
                f"<td class=\"n\">{e(u.money(f['cc'], f['a']))}</td><td class=\"n\">{e(inr(f['duty']))}</td></tr>" for f in lead]
    countries = ("<div class=\"scroll scroll--fit\"><table><tr><th>Country</th><th class=\"n\">You pay</th><th class=\"n\">Store price</th><th class=\"n\">Customs duty included</th></tr>"
                 + u.fold_rows(ranking) + "</table></div>\n" + u.more_button(len(ranking) - u.TABLE_SHOWN))

    # "I'm going to Dubai anyway"
    trips = []
    for cc in u.SEARCH_ORDER:
        here = [(p, f) for p, o in sold for f in o if f["cc"] == cc]
        good = sorted(((p, f) for p, f in here if f["save"] > 0), key=lambda pf: -pf[1]["save"])
        if not here:
            continue
        if good:
            p, f = good[0]
            say = (f"cheaper than India for {of_models(len(good), len(here))}. {'Biggest saving:' if len(good) > 1 else 'You save'} about {inr(f['save'])} on the {p['name']}"
                   if len(here) > 1 else f"the {p['name']} costs about {inr(f['save'])} less than in India")
        else:
            say = "not cheaper than India" + (" for any model" if len(here) > 1 else "")
        trips.append(f'<li><a href="/trip/{u.country_slug(cc)}/">{e(u.search_name(cc))}</a>: {e(say)}</li>')
    trips_html = "<h2>Travelling to one of these countries anyway?</h2>\n" + u.folded(trips, wrap="<ul>{}</ul>") if saves else ""

    # What differs between countries: notes for everywhere, for the cheapest countries, and for the USA and Dubai
    notes = {}
    for cc in ["*"] + order + [c for c in ("us", "ae") if c not in order]:
        for p, _, _ in firsts:
            if cc != "*" and cc not in p["variants"][0]["p"]:
                continue
            for n in p.get("compat") or []:
                if cc in (n["cc"] if isinstance(n["cc"], list) else [n["cc"]]):
                    notes.setdefault((cc, n["text"]), []).append(p["name"])
    items = []
    for (cc, text), names in notes.items():
        others = [p["name"] for p, _, _ in firsts if (cc == "*" or cc in p["variants"][0]["p"]) and p["name"] not in names]
        head = [u.search_name(cc)] if cc != "*" else []
        head += [] if not others else ["not the " + listed(others)] if len(others) < len(names) and head else [listed(names)]
        items.append(f"<li>{'<strong>' + e(', '.join(head)) + ':</strong> ' if head else ''}{e(text)}</li>")
    notes_html = f"<h2>Check before you buy {e(g['one'])} abroad</h2>\n<ul>{''.join(items)}</ul>" if items else ""

    faq = [(f"Which country is the cheapest to buy {g['one']}?", answer)]
    for cc in [c for c in u.SEARCH_ORDER if any(f["cc"] == c for f in lead)][:2]:
        if top["in"]:
            faq.append((f"Is the {lead_name} cheaper in {u.search_name(cc)} than in India?",
                        u.route_verdict(lead_p, next(f for f in lead if f["cc"] == cc))[1]))
    faq.append((f"How much customs duty do I pay on {g['one']} from abroad?",
                f"Each adult can bring goods worth up to {inr(u.CUSTOMS_ALLOWANCE_INR)} into India duty-free (Baggage Rules 2026). Above that, customs "
                f"charges about {u.CUSTOMS_DUTY:g}% on the amount over the allowance. "
                + (f"The {lead_name} from {u.prose_name(top['cc'])} comes to about {inr(top['x'])}, so the duty is about {inr(top['duty'])}. "
                   if top["duty"] else f"The {lead_name} from {u.prose_name(top['cc'])} comes to about {inr(top['x'])}, so no duty is due. ")
                + "That's if it's the only new thing you bring back: everything in your bag shares one allowance."))
    if saves:
        p, o = max(((p, o) for p, _, o in firsts + sizes if o[0]["in"]), key=lambda po: po[1][0]["save"])
        faq.append((f"Is it worth flying abroad just to buy {g['one']}?",
                    f"Only if the trip costs less than you save. The biggest saving here is about {inr(o[0]['save'])}, on the {p['name']} {o[0]['label']} from "
                    f"{u.prose_name(o[0]['cc'])}, before flights, visa and stay. Bank offers and exchange deals in India can narrow the gap too."))
    questions = "".join(f"<h3>{e(q)}</h3>\n<p>{e(a)}</p>\n" for q, a in faq)
    no_dubai = (f"<p>Dubai isn't listed for the {e(lead_name)} because we don't have a confirmed price from an official store there.</p>"
                if not any(f["cc"] == "ae" for f in lead) else "")
    by_hand = any(f["m"] for _, _, o in firsts + sizes for f in o)
    more = " ".join(f'<a href="{guide_url(x)}">{e(x["name"])}</a>' for x in GUIDES if x['slug'] != g['slug'] and x["slug"] in g["made"])
    image = f'<img src="{e(lead_p["image"])}" alt="{e(lead_name)}" width="800" height="420">' if lead_p.get("image") else ""
    body = f"""<p class="crumbs"><a href="/">← All products</a> · <a href="/cheapest/">All cheapest-country guides</a></p>
<h1>Which country is cheapest to buy {e(g['one'])}?</h1>
{image}
<p class="verdict {'no' if stay else 'yes' if saves else ''}">{e(answer)}</p>
<h2>The cheapest country for each model</h2>
{models}
<h2>{e(lead_name)} price in every country, in Indian rupees</h2>
{countries}
{no_dubai}
{trips_html}
{notes_html}
<h2>Questions</h2>
{questions}
{u.before_you_buy(lead_p, [])}
{'<h2>Other guides</h2>' + chr(10) + '<p class="pills">' + more + '</p>' if more else ''}
<p><small>Prices last updated {e(stamp[:16].replace('T', ' '))} UTC. {'* = entered by hand from an official price list or store, so check it before you travel. ' if by_hand else ''}★ = cheapest. We don't check stock. "You pay" counts local tax (California's for the USA, Ontario's for Canada), the tourist refund where there is one, a {u.DEFAULT_CARD_FEE}% card fee and Indian customs duty, as if this were the only thing you bring back.</small></p>"""
    summary = (f"India. The {lead_name} costs about {inr(-top['save'])} more in {u.prose_name(top['cc'])}, the cheapest country abroad" if stay else
               f"{u.search_name(top['cc'])} is cheapest for the {lead_name}: about {inr(top['total'])}"
               + (f", {inr(abs(top['save']))} {'less' if top['save'] > 0 else 'more'} than in India" if top["in"] else ""))
    return title, desc, body, faq, summary


def write_guides(u, products, fx, stamp):
    """Writes every guide that has products, and the list of them. Returns their addresses for the sitemap."""
    found = [(g, ps) for g in GUIDES for ps in [[p for p in guide_products(g, products) if offers(u, p, p["variants"][0], fx)]] if ps]
    made = {g["slug"] for g, _ in found}
    for g in GUIDES:                       # a family that disappeared takes its page with it
        old = os.path.join(u.ROOT, "cheapest", g["slug"], "index.html")
        if g["slug"] not in made and os.path.isfile(old):
            os.remove(old)
    if not found:
        return []
    items, urls = [], [f"{u.SITE}/cheapest/"]
    for g, ps in found:
        title, desc, body, faq, summary = guide_page(u, dict(g, made=made), ps, fx, stamp)
        u.write_file(os.path.join("cheapest", g["slug"]), u.gen_page(title, desc, guide_url(g), body, [u.faq_ld(faq)]))
        urls.append(u.SITE + guide_url(g))
        items.append(f'<li><a href="{guide_url(g)}">Cheapest country to buy {htmlmod.escape(g["one"])}</a>: {htmlmod.escape(summary)}</li>')
    body = f"""<p class="crumbs"><a href="/">← All products</a></p>
<h1>Cheapest country to buy: PriceBridge guides</h1>
<p>Which country really has the lowest price once local tax, the tourist refund, card fees and Indian customs duty are counted? Sometimes it's India.</p>
<ul>{''.join(items)}</ul>
<p>Going somewhere already? See <a href="/trip/">what's worth buying in each country</a>.</p>
<p><small>Prices last updated {htmlmod.escape(stamp[:16].replace('T', ' '))} UTC.</small></p>"""
    u.write_file("cheapest", u.gen_page("Cheapest country to buy an iPhone, PS5, Galaxy Fold or Dyson | PriceBridge",
                                        "The cheapest country for each iPhone, PS5, Samsung foldable and Dyson, in Indian rupees, after tax refunds, card fees and customs duty.",
                                        "/cheapest/", body))
    return urls
