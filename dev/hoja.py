# junta capturas en una hoja chica: python dev/hoja.py salida.jpg ancho a.jpg b.jpg ...
import sys
from PIL import Image
o,w=sys.argv[1],int(sys.argv[2]); im=[Image.open(p) for p in sys.argv[3:]]
im=[i.resize((w,int(i.height*w/i.width))) for i in im]; n=len(im); c=2 if n>1 else 1; h=max(i.height for i in im)
s=Image.new('RGB',(w*c,h*((n+c-1)//c)))
for k,i in enumerate(im): s.paste(i,((k%c)*w,(k//c)*h))
s.save(o,quality=85)
