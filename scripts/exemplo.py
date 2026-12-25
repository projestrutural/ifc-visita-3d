# Modelo de exemplo do tour ("Ver um exemplo"): arquitetura, estrutura, elétrica e hidráulica de uma casa de dois pavimentos.
# pip install ifcopenshell; python3 scripts/exemplo.py  -> public/exemplo/*.txt (arquivos IFC; o .txt é só para a hospedagem)
import ifcopenshell, ifcopenshell.guid as G, math, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "exemplo"
A=math.radians(20)
class M:
  def __init__(s,name):
    f=s.f=ifcopenshell.file(schema="IFC4"); c=f.create_entity
    s.o=c("IfcAxis2Placement3D",c("IfcCartesianPoint",(0.,0.,0.)),None,c("IfcDirection",(math.cos(A),math.sin(A),0.)))
    u=c("IfcUnitAssignment",[c("IfcSIUnit",None,"LENGTHUNIT",None,"METRE"),c("IfcSIUnit",None,"AREAUNIT",None,"SQUARE_METRE"),c("IfcSIUnit",None,"VOLUMEUNIT",None,"CUBIC_METRE"),c("IfcSIUnit",None,"PLANEANGLEUNIT",None,"RADIAN")])
    w=c("IfcAxis2Placement3D",c("IfcCartesianPoint",(0.,0.,0.)))
    s.ctx=c("IfcGeometricRepresentationContext",None,"Model",3,1e-5,w)
    s.p=c("IfcProject",G.new(),None,name,None,None,None,None,[s.ctx],u)
    s.pl=c("IfcLocalPlacement",None,s.o)
    s.site=c("IfcSite",G.new(),None,"Terreno",ObjectPlacement=s.pl); s.b=c("IfcBuilding",G.new(),None,"Edificio",ObjectPlacement=s.pl)
    s.st=[c("IfcBuildingStorey",G.new(),None,n,ObjectPlacement=s.pl,Elevation=e) for n,e in(("Térreo",0.),("1º Pavimento",3.),("Cobertura",6.))]
    c("IfcRelAggregates",G.new(),None,None,None,s.p,[s.site]);c("IfcRelAggregates",G.new(),None,None,None,s.site,[s.b]);c("IfcRelAggregates",G.new(),None,None,None,s.b,s.st)
    s.inst=[[],[],[]]; s.mats={}
  def style(s,col):
    if col not in s.mats:
      c=s.f.create_entity;r,g,b,t=col
      s.mats[col]=c("IfcSurfaceStyle",None,"BOTH",[c("IfcSurfaceStyleRendering",c("IfcColourRgb",None,r,g,b),t,ReflectanceMethod="NOTDEFINED")])
    return s.mats[col]
  def box(s,x0,y0,z0,x1,y1,z1,col):
    c=s.f.create_entity
    prof=c("IfcRectangleProfileDef","AREA",None,c("IfcAxis2Placement2D",c("IfcCartesianPoint",((x0+x1)/2,(y0+y1)/2))),float(x1-x0),float(y1-y0))
    e=c("IfcExtrudedAreaSolid",prof,c("IfcAxis2Placement3D",c("IfcCartesianPoint",(0.,0.,float(z0)))),c("IfcDirection",(0.,0.,1.)),float(z1-z0))
    c("IfcStyledItem",e,[s.style(col)]);return e
  def cyl(s,p,d,L,r,col,ref=(0.,0.,1.)):
    c=s.f.create_entity
    e=c("IfcExtrudedAreaSolid",c("IfcCircleProfileDef","AREA",None,c("IfcAxis2Placement2D",c("IfcCartesianPoint",(0.,0.))),r),c("IfcAxis2Placement3D",c("IfcCartesianPoint",tuple(map(float,p))),c("IfcDirection",d),c("IfcDirection",ref)),c("IfcDirection",(0.,0.,1.)),float(L))
    c("IfcStyledItem",e,[s.style(col)]);return e
  def el(s,t,name,st,items,ot=None):
    c=s.f.create_entity
    r=c("IfcProductDefinitionShape",None,None,[c("IfcShapeRepresentation",s.ctx,"Body","SweptSolid",items)])
    e=c(t,G.new(),None,name,None,ot,s.pl,r); s.inst[st].append(e);return e
  def save(s,p):
    for i,l in enumerate(s.inst):
      if l: s.f.create_entity("IfcRelContainedInSpatialStructure",G.new(),None,None,None,l,s.st[i])
    s.f.write(str(p))
W=(.85,.85,.83,0.);GR=(.6,.6,.6,0.);GL=(.6,.75,.85,.7);WD=(.55,.35,.2,0.)
a=M("ARQ");H=2.85
def wall(st,x0,y0,x1,y1,ops=()):
  z=3*st; T=.075; hor=y0==y1; L=(x1-x0) if hor else (y1-y0); it=[]
  def b(s0,s1,z0,z1,t=T,col=W): return a.box(x0+s0,y0-t,z+z0,x0+s1,y0+t,z+z1,col) if hor else a.box(x0-t,y0+s0,z+z0,x0+t,y0+s1,z+z1,col)
  p=0
  for (k,c,w) in sorted(ops,key=lambda o:o[1]):
    s0,s1=c-w/2,c+w/2; it.append(b(p,s0,0,H)); p=s1
    if k=="d":
      it.append(b(s0,s1,2.1,H))
      a.el("IfcDoor","Porta 80",st,[b(s0,s0+.04,0,2.1,.08,WD),b(s1-.04,s1,0,2.1,.08,WD),b(s0+.04,s1-.04,2.06,2.1,.08,WD),b(s0+.04,s1-.04,.005,2.06,.02,WD)],"Porta de abrir")
    else:
      sill=.9 if k=="w" else .1
      it.append(b(s0,s1,0,sill)); it.append(b(s0,s1,2.2,H))
      a.el("IfcWindow","Janela",st,[b(s0,s0+.05,sill,2.2,.04,GR),b(s1-.05,s1,sill,2.2,.04,GR),b(s0,s1,sill,sill+.05,.04,GR),b(s0,s1,2.15,2.2,.04,GR),b(s0+.05,s1-.05,sill+.05,2.15,.005,GL)])
  it.append(b(p,L,0,H)); a.el("IfcWall","Alvenaria 15",st,it)
for st in(0,1):
  z=3*st
  wall(st,0,0,12,0,[("d",2,1.0),("v",6,2.4),("v",10,2.4)] if st==0 else [("w",2,1.6),("v",6,2.4),("v",10,2.4)])
  wall(st,0,9,12,9,[("w",2,1.6),("w",6,1.6),("w",10,1.6)])
  wall(st,0,0,0,9,[("w",3,1.5)]); wall(st,12,0,12,9,[("v",3,2.4),("w",7,1.2)])
  wall(st,4,0,4,9,[("d",3,.9)] ); wall(st,4,5,12,5,[("d",1.5,.9),("d",6,.9)]); wall(st,8,5,8,9)
  if st==0:
    a.el("IfcSlab","Piso térreo",0,[a.box(-.1,-.1,-.05,12.1,9.1,0,GR)])
  else:
    a.el("IfcSlab","Piso 1º pav",1,[a.box(-.1,-.1,2.95,1.0,9.1,3,GR),a.box(2.2,-.1,2.95,12.1,9.1,3,GR),a.box(1,-.1,2.95,2.2,3.0,3,GR),a.box(1,7.9,2.95,2.2,9.1,3,GR)])
  a.el("IfcCovering","Forro de gesso",st,[a.box(4.1,.1,z+2.55,11.9,4.9,z+2.58,W)])
  a.el("IfcCovering","Forro de gesso",st,[a.box(4.1,5.1,z+2.55,7.9,8.9,z+2.58,W)]); a.el("IfcCovering","Forro de gesso",st,[a.box(8.1,5.1,z+2.55,11.54,8.9,z+2.58,W),a.box(11.54,5.46,z+2.55,11.9,8.9,z+2.58,W)])
  # banheiro
  LO=(.96,.96,.95,0.);CR=(.75,.77,.8,0.)
  a.el("IfcWall","Shaft hidráulico",st,[a.box(11.54,5.075,z,11.6,5.46,z+H,W),a.box(11.6,5.4,z,11.925,5.46,z+H,W)])
  a.el("IfcSanitaryTerminal","Bacia sanitária com caixa acoplada",st,[a.box(11.21,8.1,z,11.59,8.74,z+.38,LO),a.box(11.19,8.08,z+.38,11.61,8.74,z+.42,LO),a.box(11.18,8.74,z+.36,11.62,8.92,z+.78,LO)])
  a.el("IfcSanitaryTerminal","Lavatório de coluna",st,[a.box(11.7,6.93,z,11.86,7.07,z+.68,LO),a.box(11.47,6.7,z+.68,11.925,7.3,z+.74,LO),a.box(11.47,6.7,z+.74,11.52,7.3,z+.84,LO),a.box(11.82,6.7,z+.74,11.925,7.3,z+.84,LO),a.box(11.52,6.7,z+.74,11.82,6.75,z+.84,LO),a.box(11.52,7.25,z+.74,11.82,7.3,z+.84,LO)])
  a.el("IfcPlate","Box de vidro",st,[a.box(9.15,7.9,z+.03,9.158,8.92,z+1.95,GL)])
n=17;a.el("IfcStair","Escada",0,[a.box(1.05,3.05+i*.28,max(0,(i+1)*3/n-.35),2.15,3.05+(i+1)*.28,(i+1)*3/n,GR) for i in range(n)])
a.el("IfcRailing","Guarda-corpo",1,[a.box(2.2,3,3,2.25,7.9,4.05,GR),a.box(.95,3,3,1.0,7.9,4.05,GR),a.box(1,2.95,3,1.03,3,4.05,GR)])
a.el("IfcFurniture","Sofá",0,[a.box(6.6,3.9,0,9,4.8,.42,(.3,.35,.4,0.)),a.box(6.6,4.6,.42,9,4.8,.85,(.3,.35,.4,0.))])
a.el("IfcFurniture","Mesa",0,[a.box(8.4,1.5,.7,10.2,2.5,.75,WD)]+[a.box(x,y,0,x+.06,y+.06,.7,WD) for x in(8.45,10.09) for y in(1.55,2.39)])
a.el("IfcFurniture","Bancada da cozinha",0,[a.box(11.32,.12,0,11.92,.62,.84,WD),a.box(11.32,1.18,0,11.92,1.7,.84,WD),a.box(11.32,.62,0,11.36,1.18,.84,WD),a.box(11.3,.1,.84,11.45,1.72,.88,GR),a.box(11.82,.1,.84,11.925,1.72,.88,GR),a.box(11.45,.1,.84,11.82,.7,.88,GR),a.box(11.45,1.1,.84,11.82,1.72,.88,GR)])
a.el("IfcSanitaryTerminal","Cuba da cozinha",0,[a.box(11.45,.7,.7,11.82,1.1,.71,(.75,.77,.8,0.)),a.box(11.45,.7,.71,11.46,1.1,.87,(.75,.77,.8,0.)),a.box(11.81,.7,.71,11.82,1.1,.87,(.75,.77,.8,0.)),a.box(11.46,.7,.71,11.81,.71,.87,(.75,.77,.8,0.)),a.box(11.46,1.09,.71,11.81,1.1,.87,(.75,.77,.8,0.))])
a.el("IfcRoof","Cobertura",2,[a.box(-.4,-.4,6.12,12.4,9.4,6.25,GR)])
a.save(OUT/"arquitetura.txt")
s=M("EST")
for st in(0,1):
  z=3*st
  for x in(0,4,8,12):
    for y in(0,5,9): s.el("IfcColumn","P",st,[s.box(x-.07,y-.2,z if st else -.6,x+.07,y+.2,z+3,GR)])
  for y in(0,5,9): s.el("IfcBeam","V",st,[s.box(4 if y==5 else 0,y-.07,z+2.45,12,y+.07,z+2.85,GR)])
  for x in(0,4,8,12): s.el("IfcBeam","V",st,[s.box(x-.07,0,z+2.45,x+.07,9,z+2.85,GR)])
s.el("IfcSlab","L1",1,[s.box(0,0,2.85,1,9,2.95,GR),s.box(2.2,0,2.85,12,9,2.95,GR)])
s.el("IfcSlab","LC",2,[s.box(0,0,5.85,12,9,6.1,GR)])
for x in(0,4,8,12):
  for y in(0,5,9): s.el("IfcFooting","B",0,[s.box(x-.5,y-.5,-1.1,x+.5,y+.5,-.6,GR)])
for y in(0,5,9): s.el("IfcBeam","Viga baldrame",0,[s.box(4 if y==5 else 0,y-.07,-.45,12,y+.07,-.05,GR)])
for x in(0,4,8,12): s.el("IfcBeam","Viga baldrame",0,[s.box(x-.07,0,-.45,x+.07,9,-.05,GR)])
s.save(OUT/"estrutura.txt")

def axis(m,pts,r,col):
  """Trechos retos entre pontos, cada um paralelo a um eixo."""
  it=[]
  for p,q in zip(pts,pts[1:]):
    d=[q[i]-p[i] for i in range(3)]; L=math.hypot(*d)
    if L<1e-6: continue
    it.append(m.cyl(p,tuple(x/L for x in d),L,r,col,(0.,1.,0.) if abs(d[0])>1e-6 else (1.,0.,0.)))
  return it
# ---- elétrica
e=M("ELE"); PL=(.97,.97,.96,0.);DK=(.25,.26,.28,0.);YE=(.95,.72,.08,0.);LU=(1.,.97,.86,0.);T=.075;RUN=2.9 # embutido na laje, por cima das vigas
def plate(st,kind,x,y,z,n):
  """Placa 4x2 na face da parede; n = lado do ambiente (+x, -x, +y, -y)."""
  z0=3*st+z; s=1 if n[0]=="+" else -1
  def b(w,h,d0,d1,col,dz=0.):
    a0,a1=sorted((T*s+d0*s,T*s+d1*s))
    return e.box(x+a0,y-w/2,z0+dz-h/2,x+a1,y+w/2,z0+dz+h/2,col) if n[1]=="x" else e.box(x-w/2,y+a0,z0+dz-h/2,x+w/2,y+a1,z0+dz+h/2,col)
  if kind=="o": e.el("IfcOutlet","Tomada 2P+T 10 A",st,[b(.08,.12,0,.009,PL),b(.05,.05,.009,.013,(.62,.64,.66,0.)),b(.006,.02,.013,.015,DK),b(.03,.006,.013,.015,DK)])
  else: e.el("IfcSwitchingDevice","Interruptor simples" if kind=="s" else "Interruptor paralelo",st,[b(.08,.12,0,.009,PL),b(.034,.066,.009,.013,(.62,.64,.66,0.)),b(.024,.05,.013,.018,(.95,.95,.94,0.))])
BOARD=(4.,1.6)
for st in(0,1):
  z=3*st
  lamps={"hall":[(2.6,1.5),(2.9,7.0)],"sala":[(6,2.5),(10,2.5)],"quarto":[(6,7)],"banheiro":[(9.9,6.7)]}
  for k,l in lamps.items():
    for x,y in l:
      top=z+(2.55 if k!="hall" else 2.85); e.el("IfcLightFixture","Luminária de teto LED",st,[e.box(x-.2,y-.2,top-.035,x+.2,y+.2,top,LU)])
  points=[("s",4,3.7,1.1,"-x","hall"),("s",4,3.7,1.1,"+x","sala"),("s",6.2,5,1.1,"+y","quarto"),("s",9.3,5,1.1,"+y","banheiro"),
    ("o",0,1.2,.3,"+x","hall"),("o",0,6,.3,"+x","hall"),("o",4,1.0,.3,"+x","sala"),("o",7,5,.3,"-y","sala"),("o",8.7,5,.3,"-y","sala"),
    ("o",4,8,.3,"+x","quarto"),("o",8,7.4,.3,"-x","quarto"),("o",8,6,.3,"-x","quarto"),("o",8,5.7,1.1,"+x","banheiro"),("o",11.2,5,1.1,"+y","banheiro")]
  if st==0: points+=[("p",2.8,0,1.1,"+y","hall"),("o",12,.45,1.1,"-x","sala"),("o",12,1.4,1.1,"-x","sala")]
  else: points+=[("o",12,1.2,.3,"-x","sala")]
  for kind,x,y,h,n,room in points:
    plate(st,kind,x,y,h,n); lx,ly=lamps[room][0] if x==0 else min(lamps[room],key=lambda p:abs(p[0]-x)+abs(p[1]-y))
    # na parede da escada segue pela parede até passar do vão, e só então cruza pela laje
    way=[(x,y,z+h),(x,y,z+RUN)]+([(x,ly,z+RUN)] if x==0 and y>2.9 else [(lx,y,z+RUN)])+[(lx,ly,z+RUN)]
    e.el("IfcCableCarrierSegment","Eletroduto flexível Ø 25",st,axis(e,way,.0125,YE))
  bx,by=BOARD
  for k,l in lamps.items():
    for i,(x,y) in enumerate(l):
      p=(bx,by) if not i else l[i-1]; e.el("IfcCableCarrierSegment","Eletroduto flexível Ø 32",st,axis(e,[(p[0],p[1],z+RUN),(x,p[1],z+RUN),(x,y,z+RUN)]+[(x,y,z+(2.84 if k=="hall" else 2.54))],.016,YE))
  e.el("IfcElectricDistributionBoard","Quadro de distribuição",st,[e.box(bx-T-.012,by-.2,z+1.25,bx-T,by+.2,z+1.85,PL),e.box(bx-T-.018,by-.16,z+1.3,bx-T-.012,by+.16,z+1.8,(.7,.72,.74,0.))])
  e.el("IfcCableCarrierSegment","Eletroduto rígido Ø 50",st,axis(e,[(bx,by,z+1.55 if st else -.5),(bx,by,z+RUN)],.025,YE)+(axis(e,[(bx,by,-.5),(bx+.5,by,-.5),(bx+.5,-1.2,-.5)],.025,YE) if not st else axis(e,[(bx,by,2.9),(bx,by,4.6)],.025,YE)))
e.save(OUT/"eletrica.txt")
# ---- hidráulica
h=M("HID");AF=(.13,.36,.78,0.);ES=(.5,.28,.12,0.);PV=(.62,.65,.66,0.);CR=(.78,.8,.83,0.)
def pipe(st,name,pts,r,col):
  h.el("IfcPipeSegment",name,st,axis(h,pts,r,col))
  for a_,p,b_ in zip(pts,pts[1:],pts[2:]):
    d=[p[i]-a_[i] for i in range(3)];L=math.hypot(*d);k=[b_[i]-p[i] for i in range(3)];K=math.hypot(*k)
    if L<.02 or K<.02: continue
    u=[x/L for x in d];w=[x/K for x in k];R=r*1.3;c=r*1.6
    h.el("IfcPipeFitting",name.split(" - ")[0]+" - joelho 90°",st,axis(h,[tuple(p[i]-u[i]*c for i in range(3)),tuple(p[i]+u[i]*R*.7 for i in range(3))],R,col)+axis(h,[tuple(p[i]-w[i]*R*.7 for i in range(3)),tuple(p[i]+w[i]*c for i in range(3))],R,col))
h.el("IfcTank","Caixa d'água 1000 L",2,[h.box(9.4,5.6,6.4,10.8,7.0,7.3,(.16,.42,.72,0.)),h.box(9.35,5.55,7.3,10.85,7.05,7.38,(.13,.36,.64,0.)),h.box(9.4,5.8,6.25,10.8,6.0,6.4,(.6,.6,.6,0.)),h.box(9.4,6.6,6.25,10.8,6.8,6.4,(.6,.6,.6,0.))])
SX,SY=11.7,5.3
pipe(2,"Água fria - barrilete Ø 50",[(10.8,6.3,6.46),(SX,6.3,6.46),(SX,SY,6.46),(SX,SY,6.0)],.025,AF)
pipe(1,"Água fria - prumada Ø 50",[(SX,SY,6.0),(SX,SY,3.6)],.025,AF); pipe(0,"Água fria - prumada Ø 50",[(SX,SY,3.6),(SX,SY,-.52)],.025,AF)
pipe(0,"Água fria - ramal da cozinha Ø 25",[(SX,SY,-.52),(SX,.9,-.52),(11.88,.9,-.52),(11.88,.9,.87)],.0125,AF)
h.el("IfcValve","Torneira da cozinha",0,axis(h,[(11.88,.9,.88),(11.88,.9,1.12),(11.66,.9,1.12),(11.66,.9,1.06)],.011,CR))
pipe(0,"Esgoto - ramal da cozinha Ø 50",[(11.64,.9,.7),(11.64,.9,-.53),(13.4,.9,-.53)],.025,ES)
for st in(0,1):
  z=3*st; W0=12.
  pipe(st,"Água fria - ramal do banheiro Ø 25",[(SX,SY,z+.6),(W0,SY,z+.6),(W0,8.7,z+.6),(11.87,8.7,z+.6),(11.87,9.,z+.6),(8.6,9.,z+.6),(8.6,9.,z+2.1),(8.6,8.8,z+2.1)],.0125,AF)
  h.el("IfcCovering","Enchimento do canto",st,[h.box(11.835,8.665,z,11.925,8.925,z+2.55,(.96,.96,.95,0.))]) # o ramal contorna o pilar
  pipe(st,"Água fria - lavatório Ø 20",[(W0,7.,z+.6),(11.87,7.,z+.6),(11.87,7.,z+.86)],.01,AF); h.el("IfcValve","Torneira do lavatório",st,axis(h,[(11.87,7.,z+.84),(11.87,7.,z+.96),(11.74,7.,z+.96),(11.74,7.,z+.92)],.01,CR))
  pipe(st,"Água fria - bacia Ø 20",[(11.55,9.,z+.6),(11.55,9.,z+.22),(11.55,8.9,z+.22),(11.55,8.9,z+.4)],.01,AF)
  h.el("IfcValve","Registro de pressão",st,axis(h,[(8.6,9.,z+1.1),(8.6,8.87,z+1.1)],.022,CR)); h.el("IfcFlowTerminal","Chuveiro",st,axis(h,[(8.6,8.93,z+2.1),(8.6,8.62,z+2.1)],.011,CR)+axis(h,[(8.6,8.62,z+2.1),(8.6,8.62,z+2.05)],.07,CR))
  h.el("IfcWasteTerminal","Ralo sifonado 15 x 15",st,[h.box(8.525,8.225,z,8.675,8.375,z+.006,CR)])
  low=-.53 if not st else 2.7
  pipe(st,"Esgoto - bacia Ø 100",[(11.4,8.42,z),(11.4,8.42,low),(11.4,SY+.02 if st else 7.,low)]+([(11.82,SY+.02,low)] if st else [(13.4,7.,low)]),.05,ES)
  pipe(st,"Esgoto - lavatório Ø 40",[(11.78,7.,z+.66),(11.78,7.,low),(11.4,7.,low)],.02,ES); pipe(st,"Esgoto - ralo Ø 50",[(8.6,8.3,z),(8.6,8.3,low),(8.6,7.,low),(11.4,7.,low)],.025,ES)
pipe(0,"Esgoto - tubo de queda Ø 100",[(11.82,SY+.02,3.),(11.82,SY+.02,-.53),(11.82,7.,-.53)],.05,ES); pipe(1,"Esgoto - ventilação Ø 75",[(11.82,SY+.02,3.),(11.82,SY+.02,7.)],.0375,ES)
pipe(0,"Esgoto - coletor Ø 100",[(13.4,.9,-.53),(13.4,10.5,-.53)],.05,ES)
for y,n in((.9,"Caixa de gordura"),(7.,"Caixa de inspeção")): h.el("IfcDistributionChamberElement",n,0,[h.box(13.1,y-.3,-.8,13.7,y+.3,-.02,GR),h.box(13.12,y-.28,-.02,13.68,y+.28,.0,(.5,.5,.5,0.))])
for x in(-.16,12.16): pipe(1,"Pluvial - descida Ø 100",[(x,-.16,6.1),(x,-.16,3.)],.05,PV); pipe(0,"Pluvial - descida Ø 100",[(x,-.16,3.),(x,-.16,-.4),(x,-2.,-.4)],.05,PV)
for st in(0,1): h.el("IfcDuctSegment","Duto de ar condicionado",st,[h.box(x0,3,3*st+2.64,x1,3.4,3*st+2.82,(.7,.72,.74,0.)) for x0,x1 in((4.3,7.8),(8.2,11.5))])
h.save(OUT/"hidraulica.txt")
