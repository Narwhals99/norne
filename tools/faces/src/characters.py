"""The 18 people. macro = who they are (age 0 young .. 1 old), t = named sliders, fu = a trace of expression at rest,
prop = mm away from the ideal measures
(identity.py), skin / brow = how they are painted (mm on the face, see paint.py)."""
C=[]
def c(id,title,body,macro,t,**k): C.append(dict(id=id,title=title,body=body,macro=macro,t=t,**k))
# ---------------------------------------------------------------- men
c('hero','Hero','male',dict(age=.10,eth={'caucasian':1},muscle=.75,weight=.42),
  {'head-scale-horiz':-0.14,'chin-width':.25,'chin-cleft':.7,'chin-prominent':.45,'chin-bones':.35,'eyebrows-trans':-.25,'nose-scale-horiz':-.25,'nose-greek':.3,'nose-scale-vert':-.15,'cheek-bones':0.29,'mouth-scale-horiz':.2,'mouth-lowerlip-volume':.3,'eye-height2':.4,'eye-height1':.25,'eye-height3':.2,'eye-scale':.2,'eyebrows-angle':.35},prop=dict(chin=1,wide=2),
  fu={'mouthSmileLeft':0.24,'mouthSmileRight':0.24},brow=dict(y0=12.5,peak=17.5,py=.76,end=15.5,th=6.4),skin=dict(beard=.55,sun=.6))
c('lad','Lad','male',dict(age=0,eth={'caucasian':1},fem=.35,muscle=.35,weight=.5),
  {'head-scale-horiz':-0.10,'head-round':.35,'nose-curve':-.7,'nose-point':.7,'nose-scale-vert':-.55,'nose-point-width':.35,'eye-scale':.55,'chin-height':-.35,'chin-prominent':.1,'cheek-volume':.25,'eyebrows-trans':.35,'ear-wing':.9,'mouth-upperlip-volume':.35,'mouth-scale-horiz':.25,'chin-width':-.2},prop=dict(chin=-6,wide=-1,mouth=-3,eye=1,open=0.8),
  fu={'mouthSmileLeft':0.34,'mouthSmileRight':0.34},brow=dict(y0=15,peak=19.5,py=.66,end=17.5,th=4.8,dens=.8,wild=.18,dark=.8),skin=dict(beard=0,freckles=.55,blush=.9,sun=.9))
c('sunny','Sunny','male',dict(age=.12,eth={'african':1},muscle=.65,weight=.5,k=.65),
  {'head-scale-horiz':-0.09,'cheek-bones':0.33,'head-oval':.4,'mouth-scale-horiz':.05,'mouth-upperlip-volume':-.6,'mouth-lowerlip-volume':-.45,'chin-prominent':.45,'nose-scale-horiz':-.25,'eye-scale':.3,'eye-height2':.3,'eyebrows-trans':.3},prop=dict(chin=0,wide=3,eye=0.5),
  fu={'mouthSmileLeft':0.45,'mouthSmileRight':0.45,'cheekSquintLeft':.3,'cheekSquintRight':.3},brow=dict(y0=16.5,peak=21.5,py=.55,end=16.5,th=6,wild=.08),skin=dict(beard=.35,lip=.4,moles=[(-24,-22,1.0)]))
c('noble','Noble','male',dict(age=.22,eth={'caucasian':1},muscle=.4,weight=.3),
  {'head-scale-horiz':-0.21,'head-fat':-.35,'chin-height':.15,'nose-scale-vert':.15,'nose-scale-horiz':-.6,'nose-width1':-.5,'cheek-bones':0.52,'mouth-scale-horiz':-.15,'mouth-upperlip-volume':-.25,'chin-width':-.35,'eyebrows-angle':.35,'eyebrows-trans':.35,'eye-height2':.45,'eye-height1':.3,'nose-greek':.5},prop=dict(chin=3,wide=-6,mouth=1),
  fu={'mouthSmileLeft':0.2,'mouthSmileRight':0.2},brow=dict(y0=14,peak=20.5,py=.76,end=18.5,th=4.6,taper=.85,wild=.05),skin=dict(beard=.2,sun=.1,blush=.3,moles=[(21,-41,1.1)]))
c('stern-veteran','Stern Veteran','male',dict(age=.5,eth={'caucasian':1},muscle=.85,weight=.45),
  {'head-scale-horiz':-0.10,'head-square':.35,'chin-width':.45,'chin-bones':.45,'eyebrows-trans':-.7,'nose-hump':.5,'nose-scale-horiz':.25,'chin-prominent':.4,'cheek-bones':0.20,'mouth-upperlip-volume':-.3,'eye-height2':.35},prop=dict(chin=2,wide=3,open=-1),
  fu={'mouthSmileLeft':0.14,'mouthSmileRight':0.14},brow=dict(inn=9.5,y0=11,peak=16,py=.8,end=14,th=7.2,wild=.2,taper=.6),skin=dict(beard=.95,sun=.9,scars=[dict(p=[(30,-14),(27,-24),(25.5,-33)],w=.9)]))
c('grizzled-elder','Grizzled Elder','male',dict(age=.95,eth={'caucasian':1},muscle=.45,weight=.5,k=.92),
  {'head-scale-horiz':-0.09,'nose-scale-vert':.15,'nose-volume':.45,'nose-point-width':.4,'ear-scale':.7,'ear-lobe':.9,'eye-bag':.2,'cheek-volume':.1,'eyebrows-trans':-.2,'chin-prominent':.5,'eye-height2':.5,'mouth-scale-horiz':.2},prop=dict(chin=1,wide=0,mouth=1,open=-1.2,eye=-1),
  fu={'mouthSmileLeft':0.3,'mouthSmileRight':0.3,'cheekSquintLeft':.2,'cheekSquintRight':.2},brow=dict(inn=9.5,y0=13.5,peak=18.5,py=.66,end=14,th=6.4,len=9.5,wild=.4,taper=.5,dens=.9),skin=dict(beard=.5,age=1.,sun=1.))
c('brawler','Scarred Brawler','male',dict(age=.28,eth={'caucasian':.65,'african':.35},muscle=1,weight=.6),
  {'head-round':.25,'head-fat':.25,'chin-width':.6,'nose-compression':-.6,'nose-scale-horiz':.55,'nose-width2':.6,'nose-hump':.35,'eyebrows-trans':-.55,'eye-scale':-.2,'eye-height2':.35,'chin-bones':.45,'nose-trans-out':.4,'mouth-scale-horiz':.25,'chin-prominent':.3},prop=dict(chin=2,wide=8,mouth=0,eye=-1.5,open=-1.2),
  fu={'mouthSmileLeft':0.14,'mouthSmileRight':0.14,'mouthPressLeft':.3},brow=dict(y0=11.5,peak=16.5,py=.7,end=14,th=7.8,wild=.22,gap=(33,37),gapside=1),skin=dict(beard=.9,sun=1.,scars=[dict(p=[(38,27),(34,17),(33.5,9)],w=1.1),dict(p=[(41,-8),(37,-20),(31,-36)],w=1.3),dict(p=[(-15,-52),(-17,-61)],w=.8),dict(p=[(-7,3),(3,1)],w=.8)]))
c('hawk-noble','Hawk-faced Lord','male',dict(age=.5,eth={'caucasian':1},muscle=.45,weight=.28,k=.9),
  {'head-scale-horiz':-0.17,'head-invertedtriangular':.35,'nose-hump':.6,'nose-scale-depth':.2,'nose-point':-.1,'nose-volume':-.3,'nose-width1':-.4,'nose-scale-horiz':-.25,'cheek-bones':0.52,'cheek-volume':-.45,'eyebrows-angle':.7,'mouth-upperlip-volume':-.35,'chin-width':-.2,'chin-prominent':.5,'eye-height2':.5,'eye-corner2':.35},prop=dict(chin=2,wide=-4,mouth=2,ipd=-2,open=-0.6),
  fu={'mouthSmileLeft':0.2,'mouthSmileRight':0.2},brow=dict(inn=10,y0=11.5,peak=21.5,py=.8,end=19.5,th=5.6,taper=.8,wild=.1),skin=dict(beard=.55,sun=.3,tired=.1))
c('md-scoundrel','Scoundrel','male',dict(age=.15,eth={'asian':.35,'caucasian':.65},muscle=.55,weight=.3),
  {'head-scale-horiz':-0.20,'head-diamond':.35,'cheek-bones':0.52,'cheek-volume':-.4,'eye-corner2':.7,'eye-height2':.1,'nose-scale-vert':.2,'nose-scale-horiz':-.35,'chin-width':-.25,'chin-prominent':.45,'mouth-scale-horiz':.3,'eyebrows-angle':.5,'eyebrows-trans':-.25},prop=dict(chin=1,wide=-3,open=-1.2,eye=0.5),
  fu={'mouthSmileLeft':.42,'mouthSmileRight':.05,'browOuterUpLeft':.25},raceNarrow=.6,brow=dict(y0=11.5,peak=19.5,py=.8,end=18,th=5.8,taper=.8,gap=(28,31.5),gapside=-1),skin=dict(beard=.7,liner=.95,tired=.12,scars=[dict(p=[(-33,29),(-29.5,18),(-28,9)],w=1.),dict(p=[(-28,-10),(-28.5,-24)],w=1.)]))
# ---------------------------------------------------------------- women
c('fc-rose','Rose','female',dict(age=0,eth={'caucasian':.8,'asian':.2}),
  {'head-scale-horiz':-0.17,'head-oval':.5,'mouth-upperlip-volume':.45,'mouth-lowerlip-volume':.45,'eye-scale':.4,'nose-scale-horiz':-.4,'cheek-bones':0.29,'mouth-cupidsbow':.5,'chin-prominent':.3,'chin-width':-.2,'mouth-scale-horiz':-.1},
  fu={'mouthSmileLeft':0.28,'mouthSmileRight':0.28},skin=dict(lip=.62,blush=.65))
c('fc-bright','Bright','female',dict(age=0,eth={'caucasian':1},weight=.55),
  {'head-scale-horiz':-0.09,'head-round':.55,'eye-scale':.6,'nose-scale-vert':-.5,'nose-point':.6,'nose-curve':-.55,'nose-scale-horiz':-.2,'chin-height':-.4,'cheek-volume':.35,'eyebrows-trans':.35,'mouth-scale-horiz':.2,'chin-prominent':.2,'mouth-upperlip-volume':.2},prop=dict(chin=-3,wide=3,mouth=-1,eye=1,open=0.8),
  fu={'mouthSmileLeft':0.42,'mouthSmileRight':0.42,'cheekSquintLeft':.15,'cheekSquintRight':.15},brow=dict(y0=17.5,peak=22,py=.5,end=17.5,th=3.8,dark=.85),skin=dict(blush=1.,lip=.45,lipcol=(.93,.62,.62),freckles=.12))
c('fc-heroine','Heroine','female',dict(age=.12,eth={'caucasian':1},muscle=.8,weight=.42),
  {'head-scale-horiz':-0.15,'head-square':.25,'chin-bones':.25,'chin-prominent':.5,'nose-greek':.6,'nose-scale-horiz':-.25,'cheek-bones':0.45,'eyebrows-trans':-.3,'mouth-scale-horiz':.3,'chin-width':.15,'mouth-lowerlip-volume':.35,'eye-scale':.15},prop=dict(chin=2,wide=1),
  fu={'mouthSmileLeft':0.24,'mouthSmileRight':0.24},brow=dict(y0=13,peak=18.5,py=.76,end=16.5,th=5.2,wild=.09),skin=dict(lip=.4,sun=.8,blush=.4))
c('fc-gentle','Gentle','female',dict(age=0,eth={'asian':1},k=.55),
  {'head-scale-horiz':-0.12,'head-oval':.4,'eye-scale':.4,'nose-scale-horiz':-.2,'chin-width':-.35,'eyebrows-angle':-.3,'nose-width1':-.3,'mouth-scale-horiz':-.2,'mouth-upperlip-volume':-.35,'mouth-lowerlip-volume':-.2,'nose-point':.2,'chin-prominent':.35},prop=dict(chin=-1,wide=-1,open=-0.6),
  fu={'mouthSmileLeft':0.3,'mouthSmileRight':0.3},brow=dict(inn=12.5,out=45,y0=17.5,peak=20,py=.55,end=16,th=3.9,taper=.65),skin=dict(blush=.8,lip=.6,lipcol=(.93,.58,.60),liner=.65))
c('fc-spark','Spark','female',dict(age=0,eth={'caucasian':1},weight=.38),
  {'head-scale-horiz':-0.14,'head-invertedtriangular':.65,'chin-triangle':.55,'nose-point':.75,'nose-curve':-.75,'nose-scale-horiz':-.15,'nose-scale-vert':-.25,'eye-scale':.45,'eye-corner2':.7,'eyebrows-angle':.5,'mouth-scale-horiz':.45,'ear-wing':.4,'chin-prominent':.2,'cheek-bones':0.20},prop=dict(chin=-1,wide=-2,eye=0.8,open=0.5),
  fu={'mouthSmileLeft':.42,'mouthSmileRight':.2,'browOuterUpLeft':.25},brow=dict(y0=13.5,peak=21.5,py=.74,end=18.5,th=4.8,wild=.13),skin=dict(freckles=1.,blush=.8,sun=.9,lip=.3))
c('fc-warden','Young Warden','female',dict(age=.05,eth={'african':1},k=.65,muscle=.6,weight=.42),
  {'head-scale-horiz':-0.14,'cheek-bones':0.52,'head-diamond':.3,'nose-scale-horiz':-.35,'eye-corner2':.5,'eye-scale':.25,'chin-prominent':.45,'head-fat':-.2,'mouth-upperlip-volume':-.95,'mouth-lowerlip-volume':-.7,'mouth-scale-vert':-.15},prop=dict(chin=2,wide=1,mouth=1),
  fu={'mouthSmileLeft':0.24,'mouthSmileRight':0.24},brow=dict(y0=14,peak=21.5,py=.72,end=17.5,th=4.4,taper=.9,wild=.04),skin=dict(lip=.75,lipcol=(.76,.50,.47),blush=.4,liner=.7))
c('fc-matron','Iron Matron','female',dict(age=.62,eth={'caucasian':1},weight=.62,k=.9),
  {'head-scale-horiz':-0.07,'head-round':.3,'head-fat':.2,'cheek-volume':.3,'nose-volume':.3,'nose-scale-horiz':.15,'neck-double':.2,'eyebrows-trans':-.1,'chin-width':.25,'chin-prominent':.4,'eye-height2':.3,'nose-point-width':.3},prop=dict(chin=1,wide=5,open=-0.8,eye=-1),
  fu={'mouthSmileLeft':0.24,'mouthSmileRight':0.24},brow=dict(y0=14.5,peak=18.5,py=.6,end=14,th=4.6,dens=.85),skin=dict(lip=.4,lipcol=(.86,.62,.60),blush=.75,sun=.6,liner=.35))
c('fc-veteran','Scarred Veteran','female',dict(age=.42,eth={'caucasian':.75,'african':.25},muscle=.85,weight=.36),
  {'head-scale-horiz':-0.15,'head-rectangular':.3,'chin-bones':.4,'nose-hump':.45,'cheek-volume':-.35,'cheek-bones':0.39,'eyebrows-trans':-.45,'mouth-upperlip-volume':-.25,'chin-width':.2,'chin-prominent':.35,'nose-scale-horiz':.1,'mouth-scale-horiz':.2},prop=dict(chin=3,wide=1,mouth=1,open=-1),
  fu={'mouthSmileLeft':0.18,'mouthSmileRight':0.18,'mouthPressRight':.25},brow=dict(y0=12,peak=17.5,py=.76,end=15.5,th=5.4,wild=.14,gap=(30,34),gapside=1),skin=dict(lip=.2,sun=1.,blush=.4,liner=.3,tired=.1,scars=[dict(p=[(36,28),(32,18),(30.5,9)],w=1.),dict(p=[(31,-9),(28,-22),(23,-33)],w=1.2),dict(p=[(-9,-43),(-10.5,-55)],w=.8)]))
c('fc-inquisitor','Hawk Inquisitor','female',dict(age=.36,eth={'caucasian':1},weight=.25,k=.9),
  {'head-scale-horiz':-0.22,'head-fat':-.35,'nose-hump':.5,'nose-scale-depth':.2,'nose-point':-.2,'nose-width1':-.4,'nose-scale-horiz':-.3,'cheek-bones':0.59,'cheek-volume':-.45,'chin-triangle':.35,'mouth-upperlip-volume':-.3,'eyebrows-angle':.7,'eye-corner2':.6,'eye-height2':.2,'chin-prominent':.3},prop=dict(chin=4,wide=-5,mouth=1,open=-1),
  fu={'mouthSmileLeft':0.2,'mouthSmileRight':0.2},brow=dict(inn=11,y0=14.5,peak=25,py=.72,end=19.5,th=3.6,taper=.9,wild=.03),skin=dict(lip=.8,lipcol=(.76,.40,.42),blush=.2,sun=0,liner=1.,shadow=.35,moles=[(-20,-36,1.0)]))
def get(id): return next(x for x in C if x['id']==id)
