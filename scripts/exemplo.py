# Modelo de exemplo do tour ("Ver um exemplo"): arquitetura, estrutura, elétrica e hidráulica de uma casa de dois pavimentos, com pátio,
# piscina e edícula nos fundos.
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
a=M("ARQ");H=2.85;Y=13.5 # fundos da casa
EX,EY,EW,ED=0.,22.,8.,4. # edícula: canto, largura e profundidade
def wall(st,x0,y0,x1,y1,ops=()):
  z=3*st; T=.075; hor=y0==y1; L=(x1-x0) if hor else (y1-y0); it=[]
  def b(s0,s1,z0,z1,t=T,col=W): return a.box(x0+s0,y0-t,z+z0,x0+s1,y0+t,z+z1,col) if hor else a.box(x0-t,y0+s0,z+z0,x0+t,y0+s1,z+z1,col)
  p=0
  for (k,c,w) in sorted(ops,key=lambda o:o[1]):
    s0,s1=c-w/2,c+w/2; it.append(b(p,s0,0,H)); p=s1
    if k in"dg":
      it.append(b(s0,s1,2.1,H)); LF=GL if k=="g" else WD; FR=GR if k=="g" else WD
      a.el("IfcDoor","Porta de vidro" if k=="g" else "Porta principal" if st==0 and y0==y1==0 else "Porta 80",st,[b(s0,s0+.04,0,2.1,.08,FR),b(s1-.04,s1,0,2.1,.08,FR),b(s0+.04,s1-.04,2.06,2.1,.08,FR),b(s0+.04,s1-.04,.005,2.06,.02,LF)],"Porta de abrir")
    else:
      sill=.9 if k=="w" else .1
      it.append(b(s0,s1,0,sill)); it.append(b(s0,s1,2.2,H))
      a.el("IfcWindow","Janela",st,[b(s0,s0+.05,sill,2.2,.04,GR),b(s1-.05,s1,sill,2.2,.04,GR),b(s0,s1,sill,sill+.05,.04,GR),b(s0,s1,2.15,2.2,.04,GR),b(s0+.05,s1-.05,sill+.05,2.15,.005,GL)])
  it.append(b(p,L,0,H)); a.el("IfcWall","Alvenaria 15",st,it)
for st in(0,1):
  z=3*st
  wall(st,0,0,12,0,[("d",2,1.0),("v",6,2.4),("v",10,2.4)] if st==0 else [("w",2,1.6),("v",6,2.4),("v",10,2.4)])
  wall(st,0,9,12,9,[("d",3.1,.9)])
  wall(st,0,0,0,Y,[("w",3,1.5),("w",12,1.5)]); wall(st,12,0,12,Y,[("v",3,2.4),("w",7,1.2),("w",9.8,.7),("w",12,1.4)])
  wall(st,4,0,4,9,[("d",3,.9)] ); wall(st,4,5,12,5,[("d",1.5,.9),("d",6,.9)]); wall(st,8,5,8,9)
  # ala dos fundos: em baixo jantar, escritório e lavanderia; em cima três quartos
  wall(st,0,Y,12,Y,[("v",1.2,1.4),("g",2.9,1.0),("w",6,1.6),("w",10,1.6)] if st==0 else [("w",2,1.6),("w",6,1.6),("w",10,1.6)])
  if st==0: wall(st,4,9,4,Y,[("d",.78,.9)]); wall(st,4,10.4,12,10.4,[("d",1.2,.9),("d",5.2,.9)])
  else: wall(st,4,10.4,4,Y); wall(st,0,10.4,12,10.4,[("d",3,.9),("d",5.2,.9),("d",9.2,.9)])
  wall(st,8,10.4,8,Y)
  if st==0:
    a.el("IfcSlab","Piso térreo",0,[a.box(-.1,-.1,-.05,12.1,Y+.1,0,GR)])
  else:
    a.el("IfcSlab","Piso 1º pav",1,[a.box(-.1,-.1,2.95,1.0,Y+.1,3,GR),a.box(2.2,-.1,2.95,12.1,Y+.1,3,GR),a.box(1,-.1,2.95,2.2,3.0,3,GR),a.box(1,7.9,2.95,2.2,Y+.1,3,GR)])
  for x0,y0,x1,y1 in [(4.1,9.1,11.9,10.3),(4.1,10.5,7.9,Y-.1),(8.1,10.5,11.9,Y-.1),(.1,9.1 if st==0 else 10.5,3.9,Y-.1)]+([(.1,9.1,3.9,10.3)] if st else []):
    a.el("IfcCovering","Forro de gesso",st,[a.box(x0,y0,z+2.55,x1,y1,z+2.58,W)])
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

# ---- móveis: cada peça é desenhada de frente para +v e girada para o lado que olha (N = +y, S = -y, L = +x, O = -x)
FAB=(.34,.39,.45,0.);LIN=(.78,.74,.67,0.);BK=(.05,.05,.06,0.);OAK=(.66,.48,.31,0.);WH=(.93,.93,.92,0.);MT=(.42,.44,.46,0.);GN=(.22,.42,.18,0.);TC=(.67,.36,.24,0.);RD=(.62,.22,.18,0.);BL=(.2,.34,.52,0.)
def fur(name,st,x,y,look,parts,t="IfcFurniture"):
  it=[]
  for q in parts:
    if q[0]=="c": _,u,v,z0,h,rr,col=q
    else: u0,v0,z0,u1,v1,z1,col=q
    turn={"N":lambda u,v:(u,v),"S":lambda u,v:(-u,-v),"L":lambda u,v:(v,-u),"O":lambda u,v:(-v,u)}[look]
    if q[0]=="c": p=turn(u,v); it.append(a.cyl((x+p[0],y+p[1],3*st+z0),(0.,0.,1.),h,rr,col,(1.,0.,0.)))
    else:
      p,q_=turn(u0,v0),turn(u1,v1); it.append(a.box(x+min(p[0],q_[0]),y+min(p[1],q_[1]),3*st+z0,x+max(p[0],q_[0]),y+max(p[1],q_[1]),3*st+z1,col))
  return a.el(t,name,st,it)
def legs(w,d,h,col,k=.05,in_=.03): return [(sx*(w/2-in_)-k/2,sy*(d/2-in_)-k/2,0,sx*(w/2-in_)+k/2,sy*(d/2-in_)+k/2,h,col) for sx in(-1,1) for sy in(-1,1)]
def sofa(st,x,y,look,w=2.2,col=FAB,name="Sofá"):
  n=max(1,round((w-.3)/.75)); g=(w-.36)/n
  fur(name,st,x,y,look,[(-w/2,-.45,.08,w/2,.45,.28,col),(-w/2,-.45,.28,w/2,-.22,.82,col),(-w/2,-.45,.28,-w/2+.18,.45,.6,col),(w/2-.18,-.45,.28,w/2,.45,.6,col)]+[(-w/2+.18+i*g+.005,-.22,.28,-w/2+.18+(i+1)*g-.005,.43,.44,col) for i in range(n)]+[(sx*(w/2-.1)-.03,sy*.36-.03,0,sx*(w/2-.1)+.03,sy*.36+.03,.08,BK) for sx in(-1,1) for sy in(-1,1)])
def chair(st,x,y,look,col=OAK,seat=LIN,name="Cadeira"): fur(name,st,x,y,look,legs(.44,.44,.42,col,.04)+[(-.22,-.22,.42,.22,.22,.47,seat),(-.22,-.22,.47,-.18,-.18,.9,col),(.18,-.22,.47,.22,-.18,.9,col),(-.18,-.215,.6,.18,-.19,.88,seat)])
def table(st,x,y,w,d,h=.75,col=OAK,name="Mesa",leg=None): fur(name,st,x,y,"N",[(-w/2,-d/2,h-.04,w/2,d/2,h,col)]+legs(w,d,h-.04,leg or col,.06,.06))
def tv(st,x,y,look,w=1.23,z=.95): hh=w*9/16; fur('Televisão %d"'%round(math.hypot(w,hh)/.0254),st,x,y,look,[(-w/2,.0,z,w/2,.045,z+hh,BK)])
def rack(st,x,y,look,w=1.5): fur("Rack",st,x,y,look,[(-w/2,0,.1,w/2,.4,.45,OAK),(-w/2+.02,.4,.12,-.01,.415,.43,WH),(.01,.4,.12,w/2-.02,.415,.43,WH),(-w/2+.05,.04,0,-w/2+.1,.36,.1,BK),(w/2-.1,.04,0,w/2-.05,.36,.1,BK)])
def rug(st,x,y,w,d,col=LIN): fur("Tapete",st,x,y,"N",[(-w/2,-d/2,.0,w/2,d/2,.012,col),(-w/2+.08,-d/2+.08,.012,w/2-.08,d/2-.08,.014,(col[0]*.8,col[1]*.82,col[2]*.86,0.))])
def bed(st,x,y,look,w=1.58,col=BL):
  """Cabeceira encostada em v = 0, pés para +v."""
  n=2 if w>1.2 else 1; g=w/n
  fur("Cama de casal" if n==2 else "Cama de solteiro",st,x,y,look,[(-w/2-.05,0,0,w/2+.05,.06,1.05,OAK),(-w/2,.06,.08,w/2,2.04,.3,OAK),(-w/2+.01,.07,.3,w/2-.01,2.02,.5,WH),(-w/2-.01,.75,.42,w/2+.01,2.05,.53,col)]+[(-w/2+i*g+.08,.12,.5,-w/2+(i+1)*g-.08,.52,.62,WH) for i in range(n)]+[(sx*(w/2-.08)-.03,v,0,sx*(w/2-.08)+.03,v+.06,.08,BK) for sx in(-1,1) for v in(.12,1.9)])
def night(st,x,y,look): fur("Criado-mudo",st,x,y,look,[(-.22,0,.08,.22,.38,.5,OAK),(-.2,.38,.1,.2,.392,.28,WH),(-.2,.38,.3,.2,.392,.48,WH),(-.2,.02,0,-.16,.36,.08,BK),(.16,.02,0,.2,.36,.08,BK),("c",0,.19,.5,.02,.07,BK),("c",0,.19,.52,.2,.012,MT),("c",0,.19,.7,.17,.1,(.95,.9,.78,0.))])
def closet(st,x,y,look,w,h=2.3,col=WH):
  n=max(2,round(w/.5)); g=w/n
  fur("Guarda-roupa",st,x,y,look,[(-w/2,0,0,w/2,.56,h,col)]+[(-w/2+i*g+.004,.56,.06,-w/2+(i+1)*g-.004,.58,h-.02,OAK if col==WH else WH) for i in range(n)]+[(-w/2+(i+(.88 if i%2==0 else .08))*g,.58,1.,-w/2+(i+(.92 if i%2==0 else .12))*g,.6,1.25,MT) for i in range(n)])
def shelf(st,x,y,look,w,h=2.1):
  it=[(-w/2,0,0,-w/2+.025,.3,h,OAK),(w/2-.025,0,0,w/2,.3,h,OAK),(-w/2,0,0,w/2,.012,h,OAK)]; n=int(h/.35); cols=[RD,BL,GN,LIN,BK,TC,WH]
  for i in range(n+1): it.append((-w/2+.025,.012,i*(h-.025)/n,w/2-.025,.3,i*(h-.025)/n+.025,OAK))
  u=-w/2+.05;k=0
  for i in range(n):
    z0=i*(h-.025)/n+.025; u=-w/2+.05+.13*(i%3)
    while u<w/2-.3:
      ww=.12+.05*((k*7)%4); it.append((u,.05,z0,min(u+ww,w/2-.05),.24,z0+.2+.02*((k*5)%4),cols[k%7])); u+=ww+(.22 if k%4==3 else .004); k+=1
  fur("Estante com livros",st,x,y,look,it)
def plant(st,x,y,h=1.2,out=False): fur("Vaso com planta",st,x,y,"N",[("c",0,0,0,.36 if out else .3,.2 if out else .16,TC),("c",0,0,.3,h*.45,.02,(.36,.25,.16,0.))]+[("c",.14*math.cos(k*1.26)*(1 if k else 0),.14*math.sin(k*1.26)*(1 if k else 0),h*(.5+.07*(k%3)),h*.3,.13+.02*(k%2),GN) for k in range(6)])
def desk(st,x,y,look,w=1.4,pc=True):
  fur("Escrivaninha",st,x,y,look,[(-w/2,-.3,.71,w/2,.35,.75,OAK),(-w/2,-.28,0,-w/2+.04,.33,.71,WH),(w/2-.04,-.28,0,w/2,.33,.71,WH)])
  if pc: fur("Monitor LED 24",st,x,y,look,[(-.27,-.2,.88,.27,-.175,1.2,BK),(-.03,-.215,.77,.03,-.2,1.0,MT),(-.12,-.26,.75,.12,-.1,.765,MT),(-.22,.0,.75,.22,.14,.768,BK)])
# hall e sala
fur("Aparador",0,3.925,.75,"O",[(-.5,0,.72,.5,.32,.76,OAK),(-.48,.02,0,-.44,.3,.72,BK),(.44,.02,0,.48,.3,.72,BK)]); plant(0,.45,.45)
rug(0,8,2.55,2.6,1.9); sofa(0,8,4.05,"S",2.4); table(0,8,2.55,1.1,.6,.38,OAK,"Mesa de centro",BK); sofa(0,6.0,2.5,"L",.95,TC,"Poltrona")
rack(0,8,.206,"N",1.5); fur("Painel ripado da sala",0,8,.206,"N",[(-.78,0,.45,.78,.02,2.1,OAK)]+[(-.78+.06*i,.02,.45,-.745+.06*i,.035,2.1,(.58,.41,.26,0.)) for i in range(26)]); tv(0,8,.245,"N"); plant(0,4.45,.45)
fur("Ilha da cozinha",0,10.0,1.35,"N",[(-.3,-.85,0,.3,.85,.88,WH),(-.42,-.9,.88,.34,.9,.92,BK)])
for yy in(.85,1.85): fur("Banqueta",0,9.36,yy,"L",[(-.17,-.17,.56,.17,.17,.61,LIN)]+legs(.34,.34,.56,BK,.03))
fur("Geladeira",0,11.92,4.55,"O",[(-.33,0,.04,.33,.62,1.78,MT),(-.325,.62,.06,.325,.64,1.15,(.55,.57,.59,0.)),(-.325,.62,1.17,.325,.64,1.77,(.55,.57,.59,0.)),(-.29,.64,.7,-.27,.67,1.1,BK),(-.29,.64,1.22,-.27,.67,1.6,BK)])
fur("Cooktop",0,11.62,1.42,"N",[(-.16,-.22,.88,.16,.22,.886,BK)])
# biblioteca
shelf(0,6,8.925,"S",3.0); sofa(0,7.35,6.9,"O",.95,GN,"Poltrona"); sofa(0,4.65,7.6,"L",.95,GN,"Poltrona"); fur("Mesa lateral",0,6.1,7.2,"N",[("c",0,0,.5,.03,.25,OAK),("c",0,0,.02,.48,.025,BK),("c",0,0,0,.02,.16,BK)]); rug(0,6.1,7.2,1.6,1.3,TC)
# jantar
table(0,1.45,11.2,.95,1.9,.75,OAK,"Mesa de jantar",BK)
for yy in(10.6,11.2,11.8): chair(0,.72,yy,"L"); chair(0,2.18,yy,"O")
fur("Buffet",0,1.4,9.076,"N",[(-.8,0,.1,.8,.42,.85,WH),(-.8,0,.85,.8,.44,.88,OAK),(-.78,.42,.12,-.01,.435,.83,OAK),(.01,.42,.12,.78,.435,.83,OAK),(-.75,.04,0,-.7,.38,.1,BK),(.7,.04,0,.75,.38,.1,BK)])
# escritório
desk(0,6,12.95,"S",1.6); chair(0,6,12.3,"N",BK,BK,"Cadeira de escritório"); shelf(0,7.925,11.8,"O",1.5); sofa(0,4.62,12.2,"L",1.5,BL,"Sofá de dois lugares"); plant(0,7.6,13.1)
# lavanderia
for yy,n in((10.85,"Máquina de lavar"),(11.5,"Secadora")): fur(n,0,11.925,yy,"O",[(-.3,0,.02,.3,.6,.86,WH),(-.3,.6,.72,.3,.605,.84,MT),(-.19,.6,.22,.19,.615,.6,(.25,.27,.3,0.))])
a.el("IfcSanitaryTerminal","Tanque de lavar roupa",0,[a.box(11.45,12.75,.55,11.925,13.25,.6,LO),a.box(11.45,12.75,.6,11.5,13.25,.88,LO),a.box(11.875,12.75,.6,11.925,13.25,.88,LO),a.box(11.5,12.75,.6,11.875,12.8,.88,LO),a.box(11.5,13.2,.6,11.875,13.25,.88,LO),a.box(11.62,12.9,0,11.8,13.1,.55,LO)])
fur("Armário da lavanderia",0,8.076,12.2,"L",[(-.7,0,0,.7,.4,2.0,WH),(-.69,.4,.05,-.005,.415,1.98,OAK),(.005,.4,.05,.69,.415,1.98,OAK)])
# 1º pavimento
sofa(1,8,4.05,"S",2.4,LIN); rug(1,8,2.4,2.8,2.,BL); table(1,8,2.4,1.1,.6,.38,OAK,"Mesa de centro",BK); sofa(1,6.0,2.4,"L",.95,FAB,"Poltrona"); sofa(1,10.0,2.4,"O",.95,FAB,"Poltrona"); shelf(1,8,.076,"N",1.5); plant(1,4.45,.45); plant(1,11.55,4.6)
closet(1,5.95,8.925,"S",3.6); closet(1,7.925,6.6,"O",2.4); fur("Banco estofado",1,5.6,7.0,"N",[(-.6,-.22,.3,.6,.22,.45,FAB)]+legs(1.2,.44,.3,OAK,.05,.06))
bed(1,.076,12.35,"L",.98,GN); night(1,.076,11.55,"L"); closet(1,1.0,10.476,"N",1.5); desk(1,3.55,12.6,"O",1.3,False); chair(1,2.95,12.6,"L")
bed(1,6.0,Y-.076,"S",1.58); night(1,4.85,Y-.076,"S"); night(1,7.15,Y-.076,"S"); closet(1,7.1,10.476,"N",1.5)
for xx in(8.75,11.2): bed(1,xx,Y-.076,"S",.98,TC)
night(1,9.98,Y-.076,"S"); closet(1,11.1,10.476,"N",1.5)
# ---- pátio, piscina e edícula
ST=(.8,.77,.7,0.);AZ=(.42,.68,.76,0.);px0,py0,px1,py1=3.,16.,10.,19.6
def ring(x0,y0,x1,y1,hx0,hy0,hx1,hy1,z0,z1,col): return [a.box(x0,y0,z0,x1,hy0,z1,col),a.box(x0,hy1,z0,x1,y1,z1,col),a.box(x0,hy0,z0,hx0,hy1,z1,col),a.box(hx1,hy0,z0,x1,hy1,z1,col)]
a.el("IfcSlab","Piso do pátio",0,ring(-1.,Y+.1,13.,EY-.1,px0,py0,px1,py1,-.12,0,GR))
a.el("IfcBuildingElementPart","Borda da piscina",0,ring(px0-.3,py0-.3,px1+.3,py1+.3,px0+.03,py0+.03,px1-.03,py1-.03,.0,.025,ST))
a.el("IfcSlab","Laje de fundo da piscina",0,[a.box(px0-.15,py0-.15,-1.8,px1+.15,py1+.15,-1.64,GR)])
a.el("IfcBuildingElementPart","Revestimento da piscina",0,ring(px0-.15,py0-.15,px1+.15,py1+.15,px0,py0,px1,py1,-1.64,-.12,AZ)+ring(px0-.004,py0-.004,px1+.004,py1+.004,px0,py0,px1,py1,-.12,0.,AZ)+[a.box(px0,py0,-1.64,px1,py1,-1.6,AZ)])
a.el("IfcBuildingElementPart","Água da piscina",0,[a.box(px0+.002,py0+.002,-.13,px1-.002,py1-.002,-.12,(.25,.6,.75,.6))])
a.el("IfcRailing","Escada da piscina",0,[q for yy in(17.5,18.1) for q in(a.cyl((px1-.12,yy,-1.2),(0.,0.,1.),2.0,.02,(.8,.82,.84,0.),(1.,0.,0.)),a.cyl((px1-.12,yy,.8),(1.,0.,0.),.5,.02,(.8,.82,.84,0.)),a.cyl((px1+.38,yy,0.),(0.,0.,1.),.8,.02,(.8,.82,.84,0.),(1.,0.,0.)))]+[a.box(px1-.16,17.5,z,px1-.06,18.1,z+.03,(.8,.82,.84,0.)) for z in(-.4,-.7,-1.)])
for xx in(11.05,12.1):
  fur("Espreguiçadeira",0,xx,17.0,"N",[(-.33,-.95,.28,.33,.45,.34,OAK),(-.31,-.93,.34,.31,.43,.4,WH)]+[(-.33,.45+.12*i,.3+.09*i,.33,.58+.12*i,.4+.09*i,WH) for i in range(5)]+legs(.6,1.7,.28,OAK,.05,.05))
fur("Mesa do pátio",0,.6,18.,"N",[("c",0,0,.7,.04,.55,OAK),("c",0,0,.02,.68,.04,MT),("c",0,0,0,.03,.28,MT)]); fur("Guarda-sol",0,.6,18.,"N",[("c",0,0,.74,1.75,.022,MT)]+[("c",0,0,2.2+.07*i,.07,1.35-.32*i,LIN) for i in range(4)])
for dx,dy,l in((.9,0,"O"),(-.9,0,"L"),(0,.9,"S"),(0,-.9,"N")): chair(0,.6+dx,18.+dy,l,OAK,GN,"Cadeira do pátio")
for x,y in((-.6,14.2),(12.6,14.2),(12.6,21.3),(-.6,21.3)): plant(0,x,y,1.7,True)
wall(0,EX,EY,EX+EW,EY,[("g",1.1,1.0),("v",3.4,2.6),("d",6.8,.9)]); wall(0,EX,EY+ED,EX+EW,EY+ED,[("w",2.2,1.6)]); wall(0,EX,EY,EX,EY+ED); wall(0,EX+EW,EY,EX+EW,EY+ED,[("w",2.4,.8)]); wall(0,EX+5.6,EY,EX+5.6,EY+ED)
a.el("IfcSlab","Piso da edícula",0,[a.box(EX-.1,EY-.1,-.05,EX+EW+.1,EY+ED+.1,0,GR)])
for x0,x1 in((.1,5.5),(5.7,7.9)): a.el("IfcCovering","Forro de gesso",0,[a.box(x0,EY+.1,2.55,x1,EY+ED-.1,2.58,W)])
a.el("IfcRoof","Cobertura da edícula",0,[a.box(EX-.5,EY-.8,3.0,EX+EW+.5,EY+ED+.4,3.12,GR)])
tv(0,EX+.076,EY+2.,"L",1.35,1.0); rack(0,EX+.076,EY+2.,"L",1.6); sofa(0,EX+3.0,EY+2.,"O",2.2); rug(0,EX+1.7,EY+2.,1.5,2.,TC)
fur("Churrasqueira",0,EX+5.05,EY+ED-.076,"S",[(-.45,0,0,.45,.62,.85,TC),(-.45,0,.85,-.33,.62,1.7,TC),(.33,0,.85,.45,.62,1.7,TC),(-.33,0,.85,.33,.12,1.7,TC),(-.45,0,1.7,.45,.62,1.95,TC),(-.3,0,1.95,.3,.42,2.55,TC),(-.33,.14,.98,.33,.58,1.0,BK)])
fur("Bancada gourmet",0,EX+4.0,EY+ED-.076,"S",[(-.56,0,0,.56,.58,.86,WH),(-.58,0,.86,.58,.62,.9,BK)]); table(0,EX+4.72,EY+1.35,.8,.8,.75,OAK,"Mesa da edícula",BK); chair(0,EX+4.72,EY+.72,"N"); chair(0,EX+4.72,EY+1.98,"S")
LX,LY=EX+7.2,EY+ED-.09
a.el("IfcSanitaryTerminal","Bacia sanitária com caixa acoplada",0,[a.box(LX-.19,LY-.82,0,LX+.19,LY-.18,.38,LO),a.box(LX-.21,LY-.84,.38,LX+.21,LY-.18,.42,LO),a.box(LX-.22,LY-.18,.36,LX+.22,LY,.78,LO)])
a.el("IfcSanitaryTerminal","Lavatório de coluna",0,[a.box(5.74,24.23,0,5.9,24.37,.68,LO),a.box(5.675,24.,.68,6.13,24.6,.74,LO),a.box(6.08,24.,.74,6.13,24.6,.84,LO),a.box(5.675,24.,.74,5.78,24.6,.84,LO),a.box(5.78,24.,.74,6.08,24.05,.84,LO),a.box(5.78,24.55,.74,6.08,24.6,.84,LO)])
a.el("IfcFurniture","Bancada da cozinha",0,[a.box(11.32,.12,0,11.92,.62,.84,WD),a.box(11.32,1.18,0,11.92,1.7,.84,WD),a.box(11.32,.62,0,11.36,1.18,.84,WD),a.box(11.3,.1,.84,11.45,1.72,.88,GR),a.box(11.82,.1,.84,11.925,1.72,.88,GR),a.box(11.45,.1,.84,11.82,.7,.88,GR),a.box(11.45,1.1,.84,11.82,1.72,.88,GR)])
a.el("IfcSanitaryTerminal","Cuba da cozinha",0,[a.box(11.45,.7,.7,11.82,1.1,.71,(.75,.77,.8,0.)),a.box(11.45,.7,.71,11.46,1.1,.87,(.75,.77,.8,0.)),a.box(11.81,.7,.71,11.82,1.1,.87,(.75,.77,.8,0.)),a.box(11.46,.7,.71,11.81,.71,.87,(.75,.77,.8,0.)),a.box(11.46,1.09,.71,11.81,1.1,.87,(.75,.77,.8,0.))])
a.el("IfcRoof","Cobertura",2,[a.box(-.4,-.4,6.12,12.4,Y+.4,6.25,GR)])
a.save(OUT/"arquitetura.txt")
s=M("EST")
for st in(0,1):
  z=3*st
  for x in(0,4,8,12):
    for y in(0,5,9,Y): s.el("IfcColumn","P",st,[s.box(x-.07,y-.2,z if st else -.6,x+.07,y+.2,z+3,GR)])
  for y in(0,5,9,Y): s.el("IfcBeam","V",st,[s.box(4 if y==5 else 0,y-.07,z+2.45,12,y+.07,z+2.85,GR)])
  for x in(0,4,8,12): s.el("IfcBeam","V",st,[s.box(x-.07,0,z+2.45,x+.07,Y,z+2.85,GR)])
s.el("IfcSlab","L1",1,[s.box(0,0,2.85,1,Y,2.95,GR),s.box(2.2,0,2.85,12,Y,2.95,GR),s.box(1,9,2.85,2.2,Y,2.95,GR)])
s.el("IfcSlab","LC",2,[s.box(0,0,5.85,12,Y,6.1,GR)])
for x in(0,4,8,12):
  for y in(0,5,9,Y): s.el("IfcFooting","B",0,[s.box(x-.5,y-.5,-1.1,x+.5,y+.5,-.6,GR)])
for y in(0,5,9,Y): s.el("IfcBeam","Viga baldrame",0,[s.box(4 if y==5 else 0,y-.07,-.45,12,y+.07,-.05,GR)])
for x in(0,4,8,12): s.el("IfcBeam","Viga baldrame",0,[s.box(x-.07,0,-.45,x+.07,Y,-.05,GR)])
# edícula
for x in(EX,EX+5.6,EX+EW):
  for y in(EY,EY+ED): s.el("IfcColumn","P",0,[s.box(x-.07,y-.07 if y==EY else y-.13,-.6,x+.07,y+.13 if y==EY else y+.07,2.85,GR)]); s.el("IfcFooting","B",0,[s.box(x-.4,y-.4,-1.,x+.4,y+.4,-.6,GR)])
  s.el("IfcBeam","V",0,[s.box(x-.07,EY,2.55,x+.07,EY+ED,2.85,GR)]); s.el("IfcBeam","Viga baldrame",0,[s.box(x-.07,EY,-.4,x+.07,EY+ED,-.05,GR)])
for y in(EY,EY+ED): s.el("IfcBeam","V",0,[s.box(EX,y-.07,2.55,EX+EW,y+.07,2.85,GR)]); s.el("IfcBeam","Viga baldrame",0,[s.box(EX,y-.07,-.4,EX+EW,y+.07,-.05,GR)])
s.el("IfcSlab","Laje da edícula",0,[s.box(EX-.4,EY-.7,2.85,EX+EW+.4,EY+ED+.3,3.0,GR)])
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
  lamps={"hall":[(2.6,1.5),(2.9,7.0)],"sala":[(6,2.5),(10,2.5)],"quarto":[(6,7)],"banheiro":[(9.9,6.7)],"corredor":[(6,9.75),(10,9.75)],"escritorio":[(6,11.95)],"lavanderia":[(10,11.95)],"fundos":[(2.9,9.75),(1.45 if st==0 else 2,11.2 if st==0 else 11.95)]}
  for k,l in lamps.items():
    for x,y in l:
      top=z+(2.55 if k!="hall" else 2.85); e.el("IfcLightFixture","Luminária de teto LED",st,[e.box(x-.2,y-.2,top-.035,x+.2,y+.2,top,LU)])
  points=[("s",4,3.7,1.1,"-x","hall"),("s",4,3.7,1.1,"+x","sala"),("s",6.2,5,1.1,"+y","quarto"),("s",9.3,5,1.1,"+y","banheiro"),
    ("o",0,1.2,.3,"+x","hall"),("o",0,6,.3,"+x","hall"),("o",4,1.0,.3,"+x","sala"),("o",7,5,.3,"-y","sala"),("o",8.7,5,.3,"-y","sala"),
    ("o",4,8,.3,"+x","quarto"),("o",8,7.4,.3,"-x","quarto"),("o",8,6,.3,"-x","quarto"),("o",8,5.7,1.1,"+x","banheiro"),("o",11.2,5,1.1,"+y","banheiro")]
  points+=[("s",4.9 if st==0 else 5.75,10.4,1.1,"+y","escritorio") if st else ("s",5.9,10.4,1.1,"+y","escritorio"),("s",9.9,10.4,1.1,"+y","lavanderia"),("s",4 if st==0 else 2.35,11.2 if st==0 else 10.4,1.1,"-x" if st==0 else "+y","fundos"),
    ("o",7.3 if st==0 else 4.6,Y,.3,"-y","escritorio"),("o",8,12.9 if st==0 else 11.6,.3,"-x","escritorio"),("o",8.6 if st==0 else 11.4,Y,.3,"-y","lavanderia"),("o",0,10.0 if st==0 else 11.2,.3,"+x","fundos")]
  if st==0: points+=[("o",12,10.7,1.1,"-x","lavanderia"),("o",12,11.1,1.1,"-x","lavanderia"),("o",7.7,0,.6,"+y","sala"),("p",3.7,Y,1.1,"-y","fundos")]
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
# edícula: alimentação enterrada ao lado do pátio, quadro próprio, luz e tomadas
QX,QY=5.6,22.6
e.el("IfcCableCarrierSegment","Eletroduto enterrado Ø 50",0,axis(e,[(4.5,-1.2,-.5),(-1.6,-1.2,-.5),(-1.6,21.3,-.5),(5.05,21.3,-.5),(5.05,QY,-.5),(QX,QY,-.5),(QX,QY,1.55),(QX,QY,RUN)],.025,YE))
e.el("IfcElectricDistributionBoard","Quadro da edícula",0,[e.box(QX+T,QY-.15,1.3,QX+T+.012,QY+.15,1.8,PL),e.box(QX+T+.012,QY-.12,1.34,QX+T+.018,QY+.12,1.76,(.7,.72,.74,0.))])
lamps={"gourmet":[(3.,24.)],"lavabo":[(6.8,24.)]}
for k,l in lamps.items():
  for x,y in l: e.el("IfcLightFixture","Luminária de teto LED",0,[e.box(x-.2,y-.2,2.515,x+.2,y+.2,2.55,LU)]); e.el("IfcCableCarrierSegment","Eletroduto flexível Ø 32",0,axis(e,[(QX,QY,RUN),(x,QY,RUN),(x,y,RUN),(x,y,2.54)],.016,YE))
for kind,x,y,h_,n,room in(("s",1.85,22,1.1,"+y","gourmet"),("o",0,24.5,.55,"+x","gourmet"),("o",0,22.7,.3,"+x","gourmet"),("o",3.9,26,1.1,"-y","gourmet"),("s",7.5,22,1.1,"+y","lavabo"),("o",5.6,24.9,1.1,"+x","lavabo")):
  plate(0,kind,x,y,h_,n); lx,ly=lamps[room][0]; e.el("IfcCableCarrierSegment","Eletroduto flexível Ø 25",0,axis(e,[(x,y,h_),(x,y,RUN),(lx,y,RUN),(lx,ly,RUN)],.0125,YE))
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
BX,BY,BR=10.05,6.3,.75
up=lambda z,L,r_,col: h.cyl((BX,BY,z),(0.,0.,1.),L,r_,col,(1.,0.,0.))
h.el("IfcTank","Caixa d'água 1000 L",2,[up(6.4+.09*i,.09,BR-.1+.0125*i,(.16,.42,.72,0.)) for i in range(9)]+[up(7.21,.05,BR+.03,(.13,.36,.64,0.)),up(7.26,.05,BR-.08,(.13,.36,.64,0.)),up(7.31,.04,BR-.35,(.13,.36,.64,0.)),h.box(9.4,5.8,6.25,10.7,6.0,6.4,(.6,.6,.6,0.)),h.box(9.4,6.6,6.25,10.7,6.8,6.4,(.6,.6,.6,0.))])
SX,SY=11.7,5.3
pipe(2,"Água fria - barrilete Ø 50",[(10.6,6.3,6.46),(SX,6.3,6.46),(SX,SY,6.46),(SX,SY,6.0)],.025,AF)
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
pipe(0,"Esgoto - coletor Ø 100",[(13.4,.9,-.53),(13.4,27.,-.53)],.05,ES)
for y,n in((.9,"Caixa de gordura"),(7.,"Caixa de inspeção"),(13.,"Caixa de inspeção"),(21.5,"Caixa de inspeção")): h.el("IfcDistributionChamberElement",n,0,[h.box(13.1,y-.3,-.8,13.7,y+.3,-.02,GR),h.box(13.12,y-.28,-.02,13.68,y+.28,.0,(.5,.5,.5,0.))])
for x in(-.16,12.16): pipe(1,"Pluvial - descida Ø 100",[(x,-.16,6.1),(x,-.16,3.)],.05,PV); pipe(0,"Pluvial - descida Ø 100",[(x,-.16,3.),(x,-.16,-.4),(x,-2.,-.4)],.05,PV)
for st in(0,1): h.el("IfcDuctSegment","Duto de ar condicionado",st,[h.box(x0,3,3*st+2.64,x1,3.4,3*st+2.82,(.7,.72,.74,0.)) for x0,x1 in((4.3,7.8),(8.2,11.5))])
# lavanderia e edícula: água por baixo do piso, mais funda que o esgoto que ela cruza
pipe(0,"Água fria - lavanderia Ø 25",[(SX,4.2,-.52),(SX,4.2,-.66),(10.9,4.2,-.66),(10.9,12.95,-.66),(12.,12.95,-.66),(12.,12.95,1.15),(11.9,12.95,1.15)],.0125,AF); h.el("IfcValve","Torneira do tanque",0,axis(h,[(11.92,12.95,1.15),(11.76,12.95,1.15),(11.76,12.95,1.08)],.012,CR))
pipe(0,"Esgoto - tanque Ø 50",[(11.71,12.95,.5),(11.71,12.95,-.53),(13.4,12.95,-.53)],.025,ES)
pipe(0,"Água fria - edícula Ø 25",[(12.,12.95,-.66),(12.75,12.95,-.66),(12.75,26.6,-.66),(5.,26.6,-.66),(5.,25.2,-.66),(5.6,25.2,-.66),(5.6,25.2,.6),(5.6,24.3,.6),(5.72,24.3,.6),(5.72,24.3,.86)],.0125,AF)
h.el("IfcValve","Torneira do lavatório",0,axis(h,[(5.72,24.3,.84),(5.72,24.3,.96),(5.86,24.3,.96),(5.86,24.3,.92)],.01,CR))
pipe(0,"Água fria - bacia Ø 20",[(7.4,26.6,-.66),(7.4,26.0,-.66),(7.4,26.0,.22),(7.4,25.89,.22),(7.4,25.89,.4)],.01,AF)
pipe(0,"Esgoto - edícula Ø 100",[(7.2,25.4,0.),(7.2,25.4,-.53),(13.4,25.4,-.53)],.05,ES); pipe(0,"Esgoto - lavatório Ø 40",[(5.82,24.3,.66),(5.82,24.3,-.53),(7.2,24.3,-.53),(7.2,25.4,-.53)],.02,ES)
# piscina: filtro ao lado do pátio
h.el("IfcFilter","Filtro da piscina",0,[h.cyl((13.6,18.4,.05),(0.,0.,1.),.7,.24,(.85,.86,.84,0.),(1.,0.,0.)),h.cyl((13.6,18.4,.75),(0.,0.,1.),.12,.09,DK,(1.,0.,0.))]); h.el("IfcPump","Bomba da piscina",0,[h.box(13.4,17.5,.02,13.8,17.85,.3,(.2,.3,.5,0.))])
pipe(0,"Piscina - retorno Ø 50",[(13.6,18.4,.1),(13.6,18.4,-.35),(10.15,18.4,-.35)],.025,PV); pipe(0,"Piscina - sucção Ø 50",[(13.6,17.68,.1),(13.6,17.68,-.48),(10.15,17.68,-.48)],.025,PV)
h.save(OUT/"hidraulica.txt")
