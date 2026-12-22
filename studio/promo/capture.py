"""Capture real workflows on the isolated Next server started by demo.ps1."""

import datetime as dt
import json
import secrets
import sqlite3
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
base = root / "studio/frames/promo-stage/YensenLocal"
out = root / "studio/frames/screens"
out.mkdir(exist_ok=True)
origin = "http://127.0.0.1:3197"
today = dt.date.today()
key = secrets.token_hex(16)
(base / "Acceso.txt").write_text(key)
db = sqlite3.connect(base / "gestion.sqlite")
db.executescript(
    "DROP TABLE IF EXISTS records; DROP TABLE IF EXISTS changes; CREATE TABLE records(id TEXT PRIMARY KEY, kind TEXT,body TEXT,rev INTEGER); CREATE TABLE changes (id TEXT,time TEXT,previous TEXT,current TEXT);"
)


def add(id, kind, **v):
    db.execute(
        "insert into records values(?,?,?,1)",
        (
            id,
            kind,
            json.dumps(dict(id=id, kind=kind, v=v, rev=1, issue="", suggest="")),
        ),
    )


cars = json.loads((root / "app/catalog.json").read_text("utf8"))
for i, c in enumerate(cars):
    if c["src"] == "4529":
        continue
    add(
        "y-" + c["src"],
        "vehiculos",
        **{
            k: v
            for k, v in c.items()
            if k in ["name", "year", "gear", "fuel", "km", "version", "note"]
            and v != None
        },
        price=[
            42500000,
            33700000,
            7200000,
            14500000,
            18100000,
            10400000,
            6000000,
            17200000,
            0,
            6000000,
            6900000,
            18600000,
            23000000,
            15000000,
            46000000,
            9300000,
            12800000,
            15600000,
            21400000,
            14100000,
            11000000,
            26500000,
            12500000,
        ][i],
        state="Disponible",
        entryType="Propio",
    )
add("shop", "mecanicos", name="Taller Central")
add(
    "client",
    "clientes",
    name="Martina Díaz",
    city="Córdoba",
    stage="Visita agendada",
    follow=today.isoformat(),
)
for i, n in enumerate(["Luna Pérez", "Julián Ríos", "Leo Pérez", "Mica Roldán"]):
    add(
        "client" + str(i),
        "clientes",
        name=n,
        stage=["Visita agendada", "Nuevo"][i % 2],
        follow=today.isoformat(),
    )
for i, num in enumerate([4, 7, 5, 9, 8, 11]):
    month = today.replace(day=1) - dt.timedelta(days=1)
    d = today.replace(day=1)
    for _ in range(5 - i):
        d = (d - dt.timedelta(days=1)).replace(day=1)
    for j in range(num):
        date = d.replace(day=min(j + 1, today.day)).isoformat()
        model = cars[(i + j) % len(cars)]["name"]
        price = 12500000 + j * 500000
        cid = "car%d-%d" % (i, j)
        add(
            cid,
            "vehiculos",
            name=model,
            entryType="Propio",
            state="Vendido",
            price=price,
        )
        add(
            "sale" + cid,
            "ventas",
            car=cid,
            name=model,
            date=date,
            price=price,
            amount=price,
            ownRevenue=price,
            entryType="Propio",
            status="Registrada",
        )
        add(
            "cash" + cid,
            "cuentas",
            account="Caja",
            name="Cobro de venta",
            date=date,
            operation="Ingreso",
            amount=price,
        )
        add(
            "cost" + cid,
            "gastos",
            category="Servicios",
            name="Servicios del local",
            date=date,
            method="Efectivo",
            amount=2500000 + i * 310000,
            account="Caja",
        )
db.commit()
db.close()


def snap(page, name, widget=None):
    page.evaluate(
        'async()=>{document.activeElement?.blur();await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.loading!=="lazy"||i.complete).map(i=>i.decode().catch(()=>{})))}'
    )
    page.wait_for_timeout(145)
    page.screenshot(path=out / (name + ".png"), animations="disabled")
    print(name, widget.bounding_box() if widget else "")


def setup(p):
    p.set_default_timeout(4800)
    p.on("pageerror", lambda e: print(str(e)[:280]))
    p.on(
        "response",
        lambda r: print("error", r.status, r.url) if r.status >= 400 else None,
    )
    p.add_style_tag(
        content="*{caret-color:transparent!important;scroll-behavior:auto!important} ::-webkit-scrollbar{display:none} nextjs-portal{display:none!important}"
    )


def go(p, url):
    p.goto(origin + url, timeout=75000, wait_until="networkidle")
    setup(p)


def move(l, block="center"):
    l.evaluate('(el,b)=>el.scrollIntoView({block:b,behavior:"instant"})', block)


def main(b):
    global p
    ctx = b.new_context(
        viewport=dict(width=390, height=794),
        device_scale_factor=3,
        locale="es-AR",
        timezone_id="America/Argentina/Buenos_Aires",
        reduced_motion="reduce",
        is_mobile=True,
        has_touch=True,
    )
    p = ctx.new_page()
    go(p, "/gestion#stock")
    p.locator("input[name=key]").fill(key)
    p.get_by_text("Ingresar", exact=True).click()
    new = p.get_by_text("Nuevo vehículo", exact=True)
    new.wait_for(timeout=35000)
    snap(p, "stock", new)
    new.click()
    f = lambda k: p.locator('dialog [name="' + k + '"]')
    save = p.locator(".editorSubmit .btn")
    p.get_by_text("Propio", exact=True).click()
    f("photo").set_input_files(
        dict(
            name="Sonic.webp",
            mimeType="image/webp",
            buffer=(root / "public/catalogo/4529-1.webp").read_bytes(),
        )
    )
    f("brand").select_option(label="Chevrolet")
    snap(p, "new", f("model"))
    f("model").fill("Sonic")
    f("year").fill("2013")
    f("km").fill("94000")
    f("gear").select_option(label="Manual")
    f("fuel").select_option(label="Nafta")
    f("state").select_option(label="Disponible")
    f("price").fill("15000000")
    f("color").select_option(label="Azul")
    f("body").select_option(label="Hatchback")
    f("opening").fill("12000000")
    move(p.locator("dialog h2"), "start")
    snap(p, "filled")
    move(f("state"))
    snap(p, "state", f("price"))
    move(f("opening"))
    snap(p, "cost", save)
    save.click()
    p.locator("dialog").wait_for(state="hidden")
    match = p.locator(".vehicleRow").filter(has_text="Chevrolet Sonic")
    match.wait_for()
    move(match)
    snap(p, "saved", match)
    q = ctx.new_page()
    go(q, "/")
    snap(q, "home")
    q.locator(".controls .circle").last.click()
    snap(q, "home2")
    q.locator("#destacados").evaluate("e=>window.scrollTo(0,e.offsetTop-28)")
    snap(q, "featured")
    card = q.locator(".card").filter(has_text="Chevrolet Sonic")
    assert card.count() == 1
    q.get_by_text("Usados", exact=True).click()
    q.locator(".stockTop").evaluate(
        "e=>window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-44)"
    )
    snap(q, "listing", card)
    card.locator(".cardButton").click()
    snap(q, "firstdetail")
    q.keyboard.press("Escape")
    card.locator(".heart").click()
    snap(q, "liked")
    card.locator(".cardButton").click()
    snap(q, "detail")
    p.bring_to_front()
    match.locator(".entry").click()
    snap(p, "file")
    repair = p.get_by_role("button", name="Nuevo arreglo")
    move(repair)
    snap(p, "add", repair)
    repair.click()
    f("name").fill("Cambio de frenos")
    f("shop").select_option("shop")
    f("date").fill(today.isoformat())
    snap(p, "work0", f("amount"))
    f("amount").fill("500000")
    snap(p, "work", f("amount"))
    move(save, "end")
    snap(p, "worksave", save)
    save.click()
    p.wait_for_timeout(470)
    if not p.locator("dialog").count():
        match.locator(".entry").click()
    move(p.locator(".history").last, "end")
    snap(p, "record")
    p.keyboard.press("Escape")
    p.locator(".tools input").first.fill("Sonic")
    p.evaluate("window.scrollTo(0,0)")
    snap(p, "sell", match.locator(".sellIcon"))
    match.locator(".sellIcon").click()
    p.locator(".wizardBody select").nth(1).select_option("client")
    snap(p, "sale")
    cont = p.locator(".wizardFooter .btn")
    cont.click()

    def payment(method, amount):
        p.get_by_text("Agregar pago", exact=True).click()
        card = p.locator(".paymentCard").last
        card.locator("select").first.select_option(label=method)
        card.locator("input").first.fill(str(amount))
        return card

    cash = payment("Efectivo", 3000000)
    snap(p, "cash", cash)
    check = payment("Cheque", 2000000)
    check.get_by_label("Banco").fill("Banco Nación")
    check.get_by_label("Número").fill("005812")
    check.get_by_label("Librador").fill("Martina Díaz")
    check.get_by_label("Vencimiento").fill((today + dt.timedelta(days=15)).isoformat())
    move(check)
    snap(p, "checkpay", check)
    trade = payment("Vehículo recibido", 7000000)
    trade.get_by_label("Marca").select_option(label="Fiat")
    trade.get_by_label("Modelo").fill("Palio")
    trade.get_by_label("Patente").fill("ABC123")
    move(trade)
    snap(p, "trade", trade)
    plan = p.locator(".wizardBody .mandateBlock")
    plan.get_by_label("Cuotas").fill("6")
    plan.get_by_label("Primer vencimiento").fill(
        (today + dt.timedelta(days=31)).isoformat()
    )
    move(plan)
    snap(p, "finance", plan)
    cont.click()
    snap(p, "confirm", cont)
    cont.click()
    p.locator("dialog").wait_for(state="hidden")
    assert not any(
        x["name"] == "Chevrolet Sonic"
        for x in ctx.request.get(origin + "/api/catalogo").json()
    )
    data = ctx.request.get(origin + "/api/gestion").json()["rows"]
    by_id = {r["id"]: r["v"] for r in data}
    cheque = next(
        r["v"] for r in data if r["kind"] == "cheques" and r["v"]["name"] == "005812"
    )
    assert cheque["status"] == "En cartera"
    sale = cheque["sale"]
    payments = [r["v"] for r in data if r["kind"] == "pagos" and r["v"]["sale"] == sale]
    assert len(payments) == 3 and by_id[by_id[cheque["operationId"]]["check"]] == cheque
    used = by_id[next(pay["tradeCar"] for pay in payments if pay.get("tradeCar"))]
    assert used["state"] == "En preparación" and used["name"] == "Fiat Palio"
    plan_id = next(
        r["id"] for r in data if r["kind"] == "planes" and r["v"]["sale"] == sale
    )
    assert (
        len([r for r in data if r["kind"] == "cuotas" and r["v"]["plan"] == plan_id])
        == 6
    )
    print("Cheque, usado y plan vinculados.")
    go(p, "/gestion#stock")
    p.locator(".tools input").first.fill("Palio")
    snap(p, "received", p.locator(".entry").filter(has_text="Palio").first)
    go(p, "/gestion#cheques")
    snap(p, "wallet", p.locator(".entry").first)
    p.locator(".entry").first.click()
    snap(p, "chequedetail")
    go(p, "/gestion#ventas")
    p.locator(".entry").filter(has_text="Chevrolet Sonic").first.click()
    snap(p, "receipt")
    p.get_by_text("Ver plan y cuotas").click()
    snap(p, "plan")
    go(p, "/gestion#vehiculos")
    p.locator(".tools input").first.fill("Sonic")
    p.locator(".entry").filter(has_text="Chevrolet Sonic").first.click()
    move(p.locator(".history").last, "end")
    snap(p, "trace")
    go(p, "/gestion#resumen")
    p.wait_for_timeout(950)
    snap(p, "dash")
    p.evaluate("window.scrollTo(0,208)")
    snap(p, "dash2")
    go(p, "/gestion#finanzas")
    p.wait_for_timeout(950)
    snap(p, "money")
    p.get_by_text("Últimos 3 meses", exact=True).click()
    p.wait_for_timeout(800)
    p.locator(".finance-period-picker").evaluate(
        "e=>window.scrollBy(0,e.getBoundingClientRect().top-157)"
    )
    snap(p, "period")
    hist = p.get_by_text("Ingresos y gastos por mes", exact=True)
    if hist.count():
        hist.evaluate("e=>window.scrollBy(0,e.getBoundingClientRect().top-245)")
        snap(p, "chart")
    print("OK")


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    try:
        main(browser)
    except:
        print(p.locator("body").inner_text()[-850:])
        p.screenshot(path=out / "error.png")
        raise
    finally:
        browser.close()
