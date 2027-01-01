from pathlib import Path
import re
def read(p):
 return re.sub(r'(?m)^\s*//.*|/\*[\s\S]*?\*/','',Path(p).read_text(encoding='utf8'))
rows=[]
for nav,p in zip(['Root','Auth','Tabs'],['App.jsx','src/navigation/AuthNavigator.jsx','src/navigation/TabNavigator.jsx']):
 s=read(p)
 imports=dict(re.findall(r"import (\w+) from ['\"]([^'\"]+)",s))
 for r,c in re.findall(r'<(?:Stack|Tab)\.Screen\s+name="(\w+)"(?:\s+component=\{(\w+))?',s):
  f=imports.get(c.removeprefix('Planned') or r,'?').split('/')[-1]
  rows.append((r,nav,f,c.startswith('Planned')))
files={}
for p in Path('src').rglob('*.jsx'):
 s=read(p)
 d=set(re.findall(r"""(?:\b(?:navigate|replace|push|popTo)\s*\(\s*|(?:name|screen|route):\s*)['"]([A-Z]\w+)['"]""",s))
 files[p.stem]=d & {x[0] for x in rows}
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from pypdf import PdfReader
out='output/pdf/Amdaani-Navigation.pdf'
c=Canvas(out,pagesize=(595,842))
c.setTitle('Amdaani | Navigation routes')
ink='#132D46';teal='#007867';gray='#486177'
def t(x,y,s,z=10,b=False,color=ink):
 font='Helvetica-Bold' if b else 'Helvetica'
 assert x+c.stringWidth(s,font,z)<594,s
 c.setFont(font,z);c.setFillColor(color);c.drawString(x,842-y,s)
def box(x,y,w,h,col):
 c.setFillColor(col);c.rect(x,842-y-h,w,h,fill=1,stroke=0)
def start(i,title,sub):
 box(0,0,595,7,teal);t(32,40,'AMDAANI    /    MOBILE APP',10,1,teal);t(475,40,'18 DEC 2026',10,1,gray)
 t(32,81,title,25,1);t(32,105,sub,10,0,gray)
 c.bookmarkPage(str(i));c.addOutlineEntry(title,str(i))
 box(32,795,531,1,'#CADBDD');t(32,816,'NAVIGATION GUIDE     /     SOURCE CODE REVIEW',9,1,gray);t(510,816,f'{i:02}  /  06',10,1,teal)
start(1,'Navigation routes',f'{len(rows)} screen registrations across the root stack, sign-in stack and bottom tabs.')
for i,(title,line,desc) in enumerate([
('App launch','Signed out  >  Auth  >  Login       |       Signed in  >  MainTabs  >  Dashboard','Login can open SelectStore. Choosing a store can reset navigation to MainTabs.'),
('Quick actions','MainTabs  >  Add  >  NewSale, AddItem, Purchase or AddParty','The plus button opens a choice of actions. Purchase depends on access.'),
('View an invoice','Invoice  >  recent transactions  >  InvoiceDetail','Tap an invoice to open its details. PrintPreference controls the print layout.'),
('Create a delivery document','NewSale  >  InvoiceChallan  >  DeliveryDocument','The challan option saves the invoice before opening the challan screen.'),
('Deliver orders','Menu  >  Orders  >  OrderLoadingSheet  >  DeliveryDocument','OrderDetails can also open the loading sheet or start an invoice in NewSale.'),
('Convert a quotation','Menu  >  Quotations  >  QuotationPreview  >  NewSale','The quotation list also offers a direct path to the sale editor.'),
('Review stock by batch','Menu  >  Report  >  BatchStockReport','The reports menu also links to expiry, sales, purchase and tax reports.'),
('Pay for a plan','Pricings  >  ReviewOrder  >  PaymentScreen  >  PaymentSuccess or PaymentFailure','Both payment result screens can return to Pricings.')]):
 y=131+i*72
 box(32,y,3,55,teal);t(45,y+11,title,12,1,teal);t(45,y+31,line,10.5,1);t(45,y+49,desc,10,0,gray)
t(32,729,'How to use the directory',13,1)
t(32,750,'Pages 2-6 list routes alphabetically. Search for a route name to find screens that link to it.')
t(32,768,'Paths depend on permissions, plan and data. This guide traces source code without device testing.')
c.showPage()
for k in ['Dashboard','Transactions','SalesReport']:files[k].add('InvoiceDetail')
files['Dashboard'].update(['NewSale','AddItem','Purchase'])
files['Transactions'].add('PurchasePayments')
special={'Auth':'Login (default), SelectStore, Register, RegisterSimple, Onboarding','MainTabs':'Dashboard (default), Invoice, Add, Item, Menu. Also Settings, ReviewOrder and Pricings.','Add':'AddItem, NewSale, Purchase, AddParty','Invoice':'InvoiceDetail, NewSale via Transactions','QuotationEditor':'','SwitchStore':'CreateStore, MainTabs'}
data=[]
for r,n,f,g in sorted(rows):
 if r.startswith('Quotation') and f=='?':f='Quotations'
 if r=='Add':f='Quick actions'
 d=special.get(r,', '.join(sorted(files.get(f,set())))) or '-'
 lines=simpleSplit(d,'Helvetica',10,327)
 data.append((r,n,f,g,lines,max(31,12*len(lines)+10)))
pages=[[] for _ in range(5)]
last=0
for row in data:
 i=next(i for i,p in enumerate(pages) if i>=last and sum(x[-1] for x in p)+row[-1]<=598)
 last=i
 pages[i].append(row)
# keep alphabetical order
offset=0
for i,p in enumerate(pages,2):
 p=data[offset:offset+len(p)];offset+=len(p)
 start(i,p[0][0]+'  -  '+p[-1][0],'The smaller label gives the navigator and source file. An asterisk marks a store plan check.')
 box(32,125,531,26,ink);t(40,142,'ROUTE  /  IMPLEMENTATION',9,1,'#FFFFFF');t(225,142,'DESTINATIONS',9,1,'#FFFFFF')
 y=151
 for j,(r,n,f,g,lines,h) in enumerate(p):
  if j%2==0:box(32,y,531,h,'#EFF6F6')
  t(40,y+13,r+(' *' if g else ''),10.5,1,teal);t(40,y+25,n+'  /  '+f,8.5,0,gray)
  for a,l in enumerate(lines):t(225,y+13+a*12,l)
  y+=h
 print(i,y)
 assert y<753
 t(32,764,'A dash means no named destination was identified. Back actions and shared headers are omitted.',9.5,0,gray)
 t(32,780,'Sources include App.jsx, AuthNavigator.jsx, TabNavigator.jsx and screen handlers in src/.',9.5,0,gray)
 c.showPage()
c.save()
pdf=PdfReader(out)
assert len(pdf.pages)==6 and all(r in ''.join(x.extract_text() for x in pdf.pages[1:]) for r,*_ in rows)

