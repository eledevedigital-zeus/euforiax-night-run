# reemplazos exactos: python dev/_ed.py archivo.json  -> [[archivo, viejo, nuevo], ...]
import json,sys
for f,a,b in json.load(open(sys.argv[1],encoding='utf8')):
    t=open(f,encoding='utf8',newline='').read(); nl='\r\n' if '\r\n' in t else '\n'; a=a.replace('\n',nl); b=b.replace('\n',nl)
    print('OK ' if t.count(a)==1 else 'FALLA %d '%t.count(a), f, a[:60].replace('\n',' '))
    if t.count(a)>=1: open(f,'w',encoding='utf8',newline='').write(t.replace(a,b,1))
