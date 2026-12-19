import sys,glob
from PIL import Image
fs=sorted(glob.glob(sys.argv[1]));c=3;s=Image.new('RGB',(800*c,450*((len(fs)+c-1)//c)))
for i,f in enumerate(fs): s.paste(Image.open(f).resize((800,450)),(i%c*800,i//c*450))
s.save(sys.argv[2])
