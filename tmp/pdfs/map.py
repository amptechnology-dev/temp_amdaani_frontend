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
for r,n,f,g in rows:print(r,f,','.join(sorted(files.get(f,[]))))
print('extra',[(k,list(v)) for k,v in files.items() if v and k not in [x[2] for x in rows]])
