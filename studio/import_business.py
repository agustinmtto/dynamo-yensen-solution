"""Legacy Excel inspection. Persisted copies stay in the private archive."""
import datetime as dt, hashlib, json, os, pathlib, re, secrets, sqlite3, sys, collections, unicodedata
import openpyxl as xl
from decimal import Decimal

root=pathlib.Path(__file__).resolve().parents[1]
folder=root/'Excels Del Negocio'
target=pathlib.Path(os.environ['LOCALAPPDATA'])/'YensenLocal'/'archivo'/'importacion-excel'
target.mkdir(parents=True,exist_ok=True)
files=[folder/(s+'.xlsx') for s in ('CUOTAS CLIENTES','FICHAS TECNICAS AUTOS','MECANICOS','YENSEN AUTOMOTORES')]
books=[xl.load_workbook(f) for f in files]
assert [len(b.worksheets) for b in books]==[1,47,16,11], 'Revisar estructura de los libros'
def iso(x):
    if isinstance(x,dt.datetime):return x.date().isoformat()
    return x
def txt(x):return '' if x is None else str(x).strip()
def norm(x):return re.sub('[^A-Z0-9]','',unicodedata.normalize('NFD',txt(x).upper()))
def num(x):return x if type(x) in (int,float) else None
def date(x):
    x=txt(x)
    for fmt in ('%Y-%m-%d','%d.%m.%Y','%d/%m/%Y','%d-%m-%Y'):
        try:return dt.datetime.strptime(x,fmt).date().isoformat()
        except ValueError:pass
    return None
def dump(x):return json.dumps(x,ensure_ascii=False,allow_nan=False)
def total(xs):return float(sum(Decimal(str(x)) for x in xs if num(x)!=None))
sheets={};records={};tables={};controls={}
for b,book in enumerate(books):
    cached=xl.load_workbook(files[b],data_only=True)
    for j,w in enumerate(book):
        rows={};cells={};formula={}
        for row in w.rows:
            for c in row:
                if not txt(c.value):continue
                raw=iso(c.value)
                if c.data_type=='f':
                    formula[c.coordinate]=raw
                    val=iso(cached.worksheets[j][c.coordinate].value)
                else:val=raw
                rows.setdefault(c.row,{})[c.column_letter]=raw
                cells[c.coordinate]=dict(value=val,formula=formula.get(c.coordinate),style=c.style_id,format=c.number_format)
        # All supplied formulas are rectangular SUMs. Independently compare stored results.
        controls[b,j]={}
        for address,expr in formula.items():
            match=re.fullmatch(r'=SUM\(([A-Z]+\d+:[A-Z]+\d+)\)',expr)
            assert match, (b,j,address)
            actual=total(iso(c.value) for line in w[match[1]] for c in line)
            value=cells[address]['value']
            assert num(value)!=None and abs(actual-value)<.00001,(b,j,address)
            controls[b,j][address]=actual
        tables[b,j]=rows
        sheets[f'{b}.{j}']=dict(book=files[b].name,title=w.title,rows=len(rows),formulas=len(formula),cells=cells,entries=0)
for k in [(0,0),(1,0),(2,0),(2,13),(3,0),(3,1),(3,2),(3,3),(3,4),(3,5),(3,6),(3,7),(3,8),(3,9)]:
    assert tables[k]
def add(kind,key,src,loc,issue='',suggest='',**v):
    assert key not in records,key
    if src:
        sheet='%s.%s'%src
        sheets[sheet]['entries']+=1
    else:sheet=''
    records[key]=dict(kind=kind,id=key,v={k:x for k,x in v.items() if x!=None and x!=''},sheet=sheet,loc=str(loc),issue=issue,suggest=suggest,rev=1)
    return key
def warn(*parts):return ' · '.join(v for v in parts if v)
def badDate(x):return 'Fecha sin interpretar' if x and not date(x) else ''
def plate(x):
    p=norm(x)
    return p and not re.fullmatch(r'(?:[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|[A-Z]\d{3}[A-Z]{3})',p) and 'Revisar formato del dominio'
catalog=json.loads((root/'app/catalog.json').read_text(encoding='utf8'))
for a in catalog:
    add('vehiculos','y-'+a['src'],None,a['src'],state='Disponible',**{k:a[k] for k in ['name','version','year','km','fuel','gear','note']})
# A candidate never modifies the portal or confirmed costs until reviewed.
def hint(s):return 'y-'+str(s) if s else ''
candidates={0:4438,1:4747,2:4652,4:4446,6:4644,8:4605,9:4556,10:4501,15:4519,16:4710,19:4614,20:4731,23:4700,26:4529,28:4548,29:4507,31:4538,33:4432,34:4425}
for j,w in enumerate(books[1]):
    src=(1,j);r=tables[src]
    info=txt(r[4].get('D')).split('DOMINIO:')
    tag=txt(info[1]) if len(info)>1 else txt(r[3].get('D')) if j!=8 else ''
    yr=info[0].split(':')[-1].strip()
    body=txt(r[3].get('C')).split(':')[-1].strip() or txt(r[3].get('D'))
    issue={8:'El dominio de la foto del C3 figura en la ficha del C4',19:'El dominio figura en la foto del C3',4:'Comprobar cabina',7:'Dos fichas del mismo modelo y año',18:'Dos fichas del mismo modelo y año',12:'Dos años en la ficha',31:'Dos unidades de 1985',33:'Año ausente en el catálogo',37:'El año de la pestaña y el de la ficha difieren',43:'Verificar dominio con la otra ficha'}.get(j)
    fid=add('fichas',f'f{j}',src,'A1:F'+str(w.max_row),warn(issue,plate(tag)),hint(candidates.get(j)),name=w.title,brand=txt(r[3].get('B')),version=txt(r[4].get('B')),yearText=yr,body=body,plate=tag,opening=num(r[7].get('B')),reported=next((v for k,v in controls[src].items() if k.startswith('D')),None))
    for n,v in r.items():
        if n<5 or 'TOTAL' in txt(v.get('C')) or not set(v)&set('CDEF'):continue
        provider=txt(v.get('E'))
        add('trabajos',f'w{j}-{n}',src,f'C{n}:F{n}',warn(not num(v.get('D')) and 'Sin importe',not v.get('C') and 'Sin concepto',j==20 and 'Tres renglones iguales, confirmar cantidad'),file=fid,name=txt(v.get('C')),amount=num(v.get('D')),supplier=provider,shop={'CAMINO':'m8','SANCHEZ':'m7'}.get(norm(provider)),date=date(v.get('F')))
clients={}
r=tables[0,0]
starts=[n for n,v in r.items() if n>3 and v.get('B')]
for n,end in zip(starts,starts[1:]+[176]):
    v=r[n]; c=add('clientes','c'+str(n),(0,0),f'B{n}:E{n}','Posible homónimo sin teléfono' if n in (79,84) else '',name=txt(v['B']),city=txt(v.get('C')),phone=txt(v.get('E')),source='Cuotas')
    clients.setdefault(norm(v['B']),[]).append(c)
    p='p'+str(n); ref=None; balance=None;notes=[txt(v.get('G'))]
    for k in range(n+1,end):
        a=r.get(k,{})
        if num(a.get('H'))!=None:ref=a['H']
        if str(a.get('F')).startswith('='):
            balance=controls[0,0]['F'+str(k)]
            notes.append(txt(a.get('G')))
        elif a.get('E') or num(a.get('F'))!=None:
            add('cuotas','q'+str(k),(0,0),k,warn(badDate(a.get('E')),not a.get('F') and 'Fecha sin importe. Verificar vencimiento'),plan=p,date=date(a.get('E')),amount=num(a.get('F')),name=txt(a.get('D')) or ('Abono' if a.get('F') else 'Fecha a confirmar'),note=txt(a.get('G')),status='Registrado' if a.get('F') else 'Por confirmar')
    net=total(r.get(k,{}).get('F') for k in range(n,end))
    assert balance==net
    add('planes',p,(0,0),f'A{n}:H{end-1}',warn(ref!=None and net!=ref and 'El saldo F difiere de la columna H',net<0 and 'Saldo a favor a confirmar',n==15 and 'Revisar secuencia de años y refinanciación',n==29 and 'Año irregular',not v.get('D') and 'Sin vehículo indicado'),client=c,name=txt(v.get('D')),opening=v['F'],reported=balance,alternate=ref,note=' · '.join(filter(None,notes)),number=str(v['A']))
# Own accounts and third party instruments are separate. Never infer paid status from styling.
def client(name):
    found=clients.get(norm(name),[])
    return found[0] if len(found)==1 and len(txt(name).split())>=2 else None
for j in (0,1,2):
    for n,v in tables[3,j].items():
        third=j==2
        if n<(4 if third else 3):continue
        numstr=txt(v.get('C' if third else 'A'))
        amount=num(v.get('D' if third else 'C'))
        due=v.get('F' if third else 'D');issued=v.get('E' if third else 'B')
        payee=txt(v.get('G' if third else 'E'))
        add('cheques',f'h{j}-{n}',(3,j),n,warn(not numstr and 'Sin número',amount==None and 'Importe ausente o ambiguo',not date(due) and 'Vencimiento a confirmar',badDate(issued)),name=numstr,category='Tercero' if third else 'Propio',account='' if third else books[3].sheetnames[j].replace('CHEQUES ',''),received=txt(v.get('A')) if third else '',issuer=txt(v.get('B')) if third else '',beneficiary=payee,amount=amount,due=date(due),date=date(issued),note=txt(v.get('H' if third else 'F')),status='Por confirmar',client=client(v.get('A') if third else payee))
for j in range(13):
    src=(2,j);r=tables[src]
    shop=add('mecanicos',f'm{j}',src,'1:24',name=books[2].sheetnames[j],phone=txt(r.get(1,{}).get('C')),reported=next(iter(controls[src].values()),None))
    for n,v in r.items():
        if n<(4 if j==9 else 3):continue
        value=num(v.get('D' if j==0 else 'C'))
        if value==None:continue
        concept=txt(v.get('B')); d=v.get('A')
        hits=[a['id'] for a in records.values() if a['kind']=='cheques' and a['v'].get('name') in re.findall(r'\d{3,}',concept) and a['v'].get('amount')==-value]
        check=hits[0] if len(hits)==1 else ''
        add('movimientos',f'mv{j}-{n}',src,n,warn(badDate(d) if d!='SALDO' else '',not concept and 'Sin concepto',j==11 and n==12 and 'Revisar año 2023'),hint({(1,4):4644,(11,3):4454}.get((j,n))),shop=shop,amount=value,check=check,date=date(d),name=concept or txt(v.get('A') if not date(d) else ''),vehicle=txt(v.get('C')) if j==0 else '',invoice=concept if concept.isdigit() else '')
        if check:records[check]['v']['shop']=shop
    bal=total(a['v'].get('amount') for a in records.values() if a['kind']=='movimientos' and a['v']['shop']==shop)
    assert records[shop]['v'].get('reported',bal)==bal

src=(2,13);r=tables[src]
for n,j in enumerate([0,1,3,8,10,11,12,5,2],2):
    v=r[n];shop='m'+str(j)
    rec=records[shop];actual=rec['v'].get('reported')
    if 'B' in v:rec['v']['alternate']=v['B']
    rec['issue']=warn(actual!=v.get('B') and 'El resumen de deuda difiere del detalle',j in (1,3,2) and 'Confirmar variante del nombre del resumen')
    add('controles','res'+str(n),src,f'A{n}:B{n}',name=v['A'],reported=v.get('B'),shop=shop,note='Resumen de deuda. No sumar al detalle.')
for n,v in r.items():
    if n==2:
        add('creditos','credito1',src,'F2:H2',name=txt(v['H']),due=date(v['F']),amount=v['G'],category=txt(r[1]['G']))
        add('creditos','credito2',src,'M1:O22',name=txt(r[1]['M']),amount=v['N'],reported=controls[src]['N22'])
    if n in range(3,21):
        add('vencimientos','cr'+str(n),src,f'M{n}:O{n}',credit='credito2',name=v['M'],amount=v.get('N'),due=date(v['O']),status='Registrado' if 'N' in v else 'Por confirmar')
for j in (3,4):
    for n,v in tables[3,j].items():
        if n<=2:continue
        add('cuentas',f'b{j}-{n}',(3,j),n,warn(badDate(v.get('A')),j==3 and n==6 and 'Revisar año 2025',v.get('E') and 'Valor adicional sin encabezado'),account=books[3].sheetnames[j].replace('CONTROL CTA ',''),date=date(v['A']),amount=v['B'],received=txt(v.get('C')),beneficiary=txt(v.get('D')),client=client(v.get('C')),alternate=v.get('E'))
src=(3,5);r=tables[src]
for group,lo,hi,col,months,head in [('Fijo',4,18,'A','CDE',3),('Inversión',4,6,'I','JK',3),('Comisión',25,41,'A','BCD',24),('Variable',24,27,'G','HIJ',23)]:
    for n in range(lo,hi+1):
        v=r[n]
        for m in [a for a in months if a in v] or ['']:
            raw=v.get(m)
            unusual=raw!=None and (num(raw)==None or (isinstance(raw,float) and round(raw,2)!=raw))
            add('gastos',f'g{col}{n}{m}',src,f'{col}{n}'+(':'+m+str(n) if m else ''),warn(unusual and 'Verificar separadores y decimales',not m and 'Concepto sin importe'),category=group,name=txt(v[col]),period=txt(r[head].get(m)),amount=None if unusual else num(raw),note=txt(v.get('B')) if col=='A' and head==3 else '')
add('controles','extra',src,'F4:G7','Valores fuera del cuadro mensual',name='Ajustes de seguro y saldo a favor',reported=controls[src]['F7'])
for n,v in tables[3,6].items():
    if n<=2:continue
    add('mandatos','ma'+str(n),(3,6),n,warn(plate(v.get('D')),plate(v.get('I')),n==14 and 'El año no coincide con la ficha de igual dominio',n==3 and 'Dominio saliente sin titular'),name=txt(v.get('A')),tax=txt(v.get('B')),vehicle=txt(v.get('C')),plate=txt(v.get('D')),date=date(v.get('E')),buyer=txt(v.get('F')),buyerTax=txt(v.get('G')),outVehicle=txt(v.get('H')),outPlate=txt(v.get('I')),client=client(v.get('A')),buyerClient=client(v.get('F')))
for n,v in tables[3,7].items():
    if n<3 or n==22:continue
    add('controles','t'+str(n),(3,7),n,'Dato en columna Auto, no sumado' if n==7 else '',name=txt(v['C']),date=date(v['A']),supplier=txt(v['B']),vehicle=txt(v.get('D')),invoice=txt(v.get('E')),reported=num(v.get('F')),shop='m0' if n<7 else '',movement='mv0-'+str(n) if n<7 else '',note='Control de talleres. No sumar dos veces.')
add('controles','lav',(1,41),'I2:K11','Repetido en la cuenta del lavadero',name='Lavadero en ficha técnica',shop='m10',reported=controls[1,41]['J11'])
for j,proposals in [(8,{3:4614,6:4501,9:4747,11:4652,12:4529,14:4635,16:4731,19:4438,20:4556}),(9,{8:4700,11:4548,12:4507,13:4538,16:4446,17:4432,20:4644,21:4425})]:
    for n,v in tables[3,j].items():
        if n<(3 if j==8 else 6) or not v.get('B'):continue
        add('precios',f'l{j}-{n}',(3,j),n,warn(plate(v.get('G')),j==9 and v.get('H') and 'Moneda sin especificar',j==8 and n==12 and 'Validar nombre de modelo',j==9 and n==17 and 'Año sin confirmar en catálogo'),hint(proposals.get(n)),name=txt(v['B']),number=txt(v.get('A')),yearText=txt(v.get('C')),color=txt(v.get('D')),extra=txt(v.get('E')),body=txt(v.get('F')),plate=txt(v.get('G')),amount=v.get('H'),currency='USD' if j==8 else 'Sin confirmar',category='Autos' if j==8 else 'Camionetas',date='2026-12-09' if j==8 else '2026-11-24')
for a in records.values():
    v=a['v']
    if a['kind'] in ['mandatos','precios']:
        for key,link in [('plate','file'),('outPlate','outFile')]:
            tag=norm(v.get(key))
            if not tag or plate(tag) or (a['id']=='ma14' and link=='outFile'):continue
            found=[b['id'] for b in records.values() if b['kind']=='fichas' and tag==norm(b['v'].get('plate'))]
            if len(found)==1:v[link]=found[0]
    if a['sheet'] and a['kind']!='controles' and a['suggest']:assert a['suggest'] in records
# Verified against visible plates in the original gallery. The C3/C4 discrepancy is excluded.
for j,src in [(1,'4747'),(10,'4501'),(26,'4529')]:
    rec=records['f'+str(j)]
    assert rec['suggest']=='y-'+src
    rec['v']['car']=rec['suggest']
    rec['suggest']=''
    records['y-'+src]['v']['plate']=rec['v']['plate']
    for a in records.values():
        if a['kind']=='precios' and a['v'].get('file')==rec['id']:
            a['v']['car']='y-'+src
            a['suggest']=''
for key,sh in sheets.items():
    sh['summary']=[dict(cell=k,result=v['value'],formula=v['formula']) for k,v in sh['cells'].items() if v.get('formula')]
counts=collections.Counter(a['kind'] for a in records.values())
print(counts,'formulas',sum(x['formulas'] for x in sheets.values()),'links',collections.Counter(k for a in records.values() for k in a['v'] if k in ('file','client','check','shop','outFile')),'F/H',sum('saldo F' in r['issue'] for r in records.values()))
print('suggestions',sum(bool(a['suggest']) for a in records.values()),'review',sum(bool(a['issue']) for a in records.values()))
assert counts['planes']==28 and counts['clientes']==28 and counts['cheques']==57 and counts['vehiculos']==23
if '--verify' in sys.argv:sys.exit(0)
path=target/'gestion.sqlite'
if path.exists():sys.exit('La base ya existe. No se reemplazaron datos.')
tmp=target/('import-'+secrets.token_hex(5)+'.sqlite')
db=sqlite3.connect(tmp)
db.executescript("""
CREATE TABLE records (id TEXT PRIMARY KEY,kind TEXT NOT NULL,body TEXT NOT NULL,rev INTEGER NOT NULL);
CREATE TABLE original (id TEXT PRIMARY KEY,body TEXT NOT NULL);
CREATE TABLE sheets (id TEXT PRIMARY KEY,body TEXT NOT NULL);
CREATE TABLE changes (id TEXT, time TEXT, previous TEXT, current TEXT);
CREATE TABLE sources (book TEXT,sha256 TEXT);
""")
with db:
    for f in files:db.execute('INSERT INTO sources VALUES(?,?)',(f.name,hashlib.sha256(f.read_bytes()).hexdigest()))
    for k,a in records.items():
        db.execute('INSERT INTO records VALUES(?,?,?,1)',(k,a['kind'],dump(a)))
        db.execute('INSERT INTO original VALUES(?,?)',(k,dump(a)))
    for k,sh in sheets.items():db.execute('INSERT INTO sheets VALUES(?,?)',(k,dump(sh)))
assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
assert all(json.loads(body)==records[k] for k,body in db.execute('SELECT id,body FROM records'))
db.close()
if not (target/'Acceso.txt').exists():(target/'Acceso.txt').write_text(secrets.token_urlsafe(18),encoding='utf8')
tmp.rename(path)

