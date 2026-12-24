#!/usr/bin/env python3
"""Bake original, deterministic Mechanicus pixel art; requires Pillow.

All artwork is drawn from original shapes at native pixel resolution. No
third-party image, model or game data is used. Outputs a POT PNG and TS metadata.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import random
import json
import math

ROOT = Path(__file__).resolve().parents[1]
frames = {}
INK = '#101b23'
DARK = '#26363c'
STEEL = '#526268'
EDGE = '#92a2a0'
TEAL = '#337e79'
LIGHT = '#8ce4ce'
AMBER = '#dca052'
RUST = '#99523a'
RED = '#f06045'

def frame(name, size, painter, anchor=(0, 0), flash=False):
    im = Image.new('RGBA', size)
    painter(ImageDraw.Draw(im))
    frames[name] = (im, anchor)
    if flash:
        mask = Image.new('RGBA', size)
        mask.paste('#fff5da', (0, 0, *size), im.getchannel('A'))
        frames[name + '.hit'] = (mask, anchor)

def rect(d, x0, y0, x1, y1, fill, outline=None):
    d.rectangle((x0,y0,x1,y1),fill=fill,outline=outline)

def tile(name, n, fn):
    for i in range(n):
        frame('tile.'+name+'.'+str(i), (16,16), lambda d,i=i: fn(d,i))

def concrete(d,i):
    rect(d,0,0,15,15,'#303c40')
    rect(d,0,0,15,0,'#3b494a')
    rect(d,0,15,15,15,'#202b30')
    rect(d,15,0,15,15,'#202b30')
    r=random.Random(81+i)
    for _ in range(18):
        x,y=r.randrange(1,15),r.randrange(1,15)
        d.point((x,y),fill=r.choice(['#39474a','#263438','#475353']))
    if i==3:
        d.line([(2,3),(5,5),(5,8),(10,11),(12,11)],fill='#20292c')
        d.point((6,8),fill='#58605b')

def metal(d,i):
    rect(d,0,0,15,15,'#26353d')
    rect(d,1,1,14,14,'#485a5e')
    rect(d,1,1,14,1,'#7a8882')
    rect(d,2,3,13,12,'#39494e')
    for x,y in [(2,2),(13,2),(2,13),(13,13)]:
        d.point((x,y),fill='#a0a69a')
    for y in (5,8,11):
        for x in (4,8,12):
            d.line((x-1,y,x,y-1),fill='#61716f')
    if i==3:
        d.line((4,12,11,5),fill='#6a4836')
        d.point((5,11),fill='#b47b4b')

def wall(d,i):
    rect(d,0,0,15,15,INK)
    rect(d,0,0,15,4,'#6a7774')
    rect(d,0,0,15,0,'#a0aaa1')
    rect(d,1,5,14,13,'#3e4e52')
    rect(d,2,6,13,7,'#82928a')
    rect(d,2,8,13,12,'#29393f')
    for x in (3,12):
        rect(d,x,8,x,12,'#485b60')
        d.point((x,6),fill=AMBER)
    if i%2==1:
        for x in (5,9): d.line((x,10,x+2,8),fill=AMBER,width=2)
    if i==3: d.line((5,12,11,9),fill=RUST)

def pipe(d,i):
    rect(d,0,0,15,15,INK)
    rect(d,1,0,14,15,'#374449')
    for x in (3,10):
        rect(d,x,0,x+3,15,'#293f43')
        rect(d,x+1,0,x+2,15,'#70918a')
        rect(d,x,3,x+3,4,'#a0ad9e')
        rect(d,x,11,x+3,12,'#81958a')
    rect(d,0,7,15,8,'#35474c')
    rect(d,6,6,9,9,RUST,INK)
    d.point((7,7),fill=AMBER if i%2==0 else '#84623a')

def liquid(d,i,kind):
    concrete(d,i)
    palettes={
      'puddle_water':('#203a49','#246177','#6ba6b1'),
      'spill_oil':('#171e24','#343047','#73536a'),
      'sheet_ice':('#476e7b','#76a5ae','#d0e7de'),
      'hazard_acid':('#2e422e','#568049','#a6bd61'),
    }
    low,mid,hi=palettes[kind]
    # Flooded cells share the same base at tile edges, creating contiguous
    # pools rather than a checkerboard of isolated drops.
    rect(d,0,0,15,15,low)
    d.polygon([(0,3),(6,2),(13,4),(15,3),(15,11),(9,13),(4,11),(0,12)],fill=mid)
    if kind=='sheet_ice':
        d.line([(2,7),(7,7),(10,4)],fill=hi)
        d.line([(7,7),(9,12),(13,11)],fill=hi)
    else:
        d.line((3+i,6,6+i,6),fill=hi)
        d.line((8-i,10,11-i,10),fill=hi)
        if kind=='hazard_acid':
            d.ellipse((8,3+i,10,5+i),outline=hi)
        elif kind=='spill_oil':
            d.line((3,8,5,8),fill='#57606c')
for name,fn in [('floor_concrete',concrete),('floor_metal',metal),('wall_reinforced',wall),('wall_pipe',pipe)]:
    tile(name,4,fn)
for name in ['puddle_water','spill_oil','sheet_ice','hazard_acid']:
    tile(name,4,lambda d,i,name=name:liquid(d,i,name))

def machinery(d,kind,state,i):
    # Tile-sized equipment; shadows and corners remain transparent.
    rect(d,2,13,13,15,'#172126')
    if kind=='barrel_oil':
        rect(d,3,2,12,13,RUST,INK)
        d.ellipse((2,0,13,5),fill='#b47b4b',outline=INK)
        for y in (5,11): rect(d,2,y,13,y+1,'#353e3f')
        rect(d,5,6,10,9,AMBER,INK)
        d.point((7,7),fill=INK)
        if state=='ignited':
            d.polygon([(5,7),(4,3),(6,1),(7,4),(9,0),(11,5),(9,8)],fill=RED)
            rect(d,7,4,8,6,'#ffe097')
    elif kind=='canister_cryo':
        rect(d,4,1,11,14,'#9bb7b7',INK)
        rect(d,5,3,10,11,'#317a8c')
        rect(d,6,4,7,9,'#bce7dc')
        rect(d,3,1,12,3,'#3c4d55',INK)
        rect(d,3,12,12,14,'#3c4d55',INK)
        rect(d,8,6,9,8,'#d5e7e1')
    elif kind=='generator_arc':
        rect(d,1,1,14,14,DARK,INK)
        rect(d,2,2,13,3,EDGE)
        for x in (2,11):
            rect(d,x,5,x+2,12,STEEL,INK)
            rect(d,x+1,6,x+1,11,EDGE)
        rect(d,5,4,10,11,'#264d59',INK)
        d.line([(7,4),(9,6),(6,8),(8,10)],fill=LIGHT if i==0 else '#fff1a6',width=2)
        d.point((12,3),fill=AMBER)
    elif kind=='crate_scrap':
        rect(d,1,1,14,14,'#494f43',INK)
        rect(d,2,2,13,3,'#9e9870')
        rect(d,3,4,12,12,'#746244',INK)
        d.line((3,4,12,12),fill='#3f3b32',width=2)
        d.line((12,4,3,12),fill='#b09359',width=2)
        rect(d,6,6,9,9,DARK,INK)
    elif kind=='terminal_security':
        rect(d,2,1,13,14,DARK,INK)
        rect(d,3,2,12,9,STEEL)
        rect(d,4,3,11,7,'#203b33' if state=='open' else '#492b2a',INK)
        color=LIGHT if state=='open' else RED
        d.line((5,5,9,5),fill=color)
        d.point((6+i,6),fill=color)
        rect(d,4,10,11,12,'#14282e')
        for x in (5,7,9): d.point((x,11),fill=EDGE)
        d.point((12,13),fill=color)
    elif kind=='blast_door':
        if state=='open':
            rect(d,0,0,15,3,STEEL,INK)
            rect(d,0,12,15,15,STEEL,INK)
            rect(d,2,1,5,2,LIGHT)
            rect(d,10,13,13,14,LIGHT)
        else:
            rect(d,0,0,15,15,INK)
            rect(d,1,1,14,14,STEEL)
            rect(d,2,2,7,13,'#6c7770')
            rect(d,8,2,13,13,'#455452')
            d.line((7,1,7,14),fill=INK)
            for x in (2,11): rect(d,x,2,x+2,3,AMBER)
            rect(d,5,6,10,9,INK)
            rect(d,6,7,9,8,RED)
    elif kind=='turret':
        d.ellipse((1,4,14,15),fill=DARK,outline=INK)
        rect(d,4,4,11,11,STEEL,INK)
        rect(d,6,0,9,7,EDGE,INK)
        rect(d,6,8,9,9,RED)
    elif kind=='conduit_wire':
        d.line([(0,8),(5,8),(7,6),(15,6)],fill=INK,width=5)
        d.line([(0,8),(5,8),(7,6),(15,6)],fill=TEAL,width=2)
        rect(d,6,5,9,9,EDGE,INK)
        d.point((7,7),fill=LIGHT)
for kind,states,count in [
    ('barrel_oil',['normal','ignited'],1),('canister_cryo',['normal'],1),
    ('generator_arc',['normal'],2),('crate_scrap',['normal'],1),
    ('terminal_security',['normal','open'],2),('blast_door',['normal','open'],1),
    ('turret',['normal'],1),('conduit_wire',['normal'],1)]:
    for state in states:
        for i in range(count):
            frame(f'prop.{kind}.{state}.{i}',(16,16),
                  lambda d,kind=kind,state=state,i=i:machinery(d,kind,state,i))

def engineer(d,dir,i):
    # 24px canvas, (12,14) is the simulation's body center.
    step=(0,2,0,-2,0)[i]
    side=dir in ('left','right')
    left=-step if side else step
    # boots and articulated legs
    for x,off in [(7,left),(13,-left)]:
        rect(d,x,16+off,x+3,21+off,DARK,INK)
        rect(d,x-1,20+off,x+3,21+off,STEEL,INK)
    # shoulders, suit and piping
    d.polygon([(5,9),(8,7),(15,7),(18,10),(17,16),(14,18),(9,18),(6,16)],fill=INK)
    rect(d,8,9,15,16,TEAL)
    rect(d,9,10,11,14,'#5eaaa0')
    rect(d,6,10,8,15,STEEL,INK)
    rect(d,15,10,17,15,STEEL,INK)
    rect(d,9,16,14,17,AMBER)
    if dir=='up':
        rect(d,8,8,15,15,DARK,INK)
        rect(d,10,10,13,13,TEAL)
        rect(d,10,11,13,11,LIGHT)
    else:
        rect(d,10,11,13,13,'#24494c',INK)
        d.point((11,12),fill=LIGHT)
    # helmet
    d.polygon([(8,3),(10,2),(14,2),(16,4),(16,8),(14,10),(9,10),(7,7),(7,4)],fill=INK)
    rect(d,9,3,14,4,EDGE)
    rect(d,8,5,15,8,STEEL)
    if dir=='up':
        rect(d,10,5,13,7,DARK)
        d.point((12,5),fill=AMBER)
    elif side:
        x=8 if dir=='left' else 13
        rect(d,x,5,x+2,6,LIGHT)
        rect(d,11,8,12,8,DARK)
    else:
        rect(d,9,5,14,6,LIGHT)
        rect(d,10,8,13,8,DARK)

for direction in ('up','down','left','right'):
    for i in range(5):
        frame(f'player.{direction}.{i}',(24,24),lambda d,i=i,direction=direction:engineer(d,direction,i),(12,14))

def drone(d,i):
    d.polygon([(7,10),(10,6),(15,5),(19,9),(19,14),(15,18),(9,17),(5,13)],fill=INK)
    rect(d,9,7,15,16,STEEL)
    rect(d,9,7,15,8,EDGE)
    rect(d,8,10,16,13,DARK,INK)
    rect(d,11,10,13,12,RED)
    d.point((12,10),fill='#ffd1a0')
    for a in (i*math.pi/4,i*math.pi/4+math.pi):
        x=12+round(math.cos(a)*8)
        y=12+round(math.sin(a)*8)
        d.line((12,12,x,y),fill=STEEL,width=2)
        rect(d,x-1,y-1,x+2,y+1,EDGE,INK)

def sentry(d,i):
    d.polygon([(5,10),(9,7),(15,7),(19,10),(19,18),(16,20),(8,20),(5,17)],fill=INK)
    rect(d,7,11,17,18,STEEL)
    rect(d,8,12,15,16,'#38494e')
    rect(d,10,4,13,10,EDGE,INK)
    rect(d,8,8,15,12,DARK,INK)
    rect(d,10,9,13,10,RED if not i else AMBER)
    for x in (7,15): rect(d,x,17,x+2,19,'#253337')
    d.point((12,5),fill=LIGHT)

def heavy(d,i):
    # Anchor at (16,16); broad shield remains visually distinct.
    shift=1 if i==1 else 0
    for x,y in [(7,21+shift),(19,21-shift)]: rect(d,x,y,x+5,y+5,DARK,INK)
    d.polygon([(8,6),(23,6),(27,12),(25,22),(7,22),(4,13)],fill=INK)
    rect(d,9,8,22,20,STEEL)
    rect(d,11,9,20,11,EDGE)
    rect(d,11,12,20,14,DARK,INK)
    rect(d,13,12,18,13,RED if i<2 else '#ffda7a')
    d.polygon([(5,15),(26,15),(26,20),(21,23),(10,23),(5,20)],fill='#876443',outline=INK)
    rect(d,7,16,24,17,AMBER)
    for x in (9,15,21): d.line((x,20,x+2,18),fill='#392e2b',width=2)

def boss(d,i):
    d.polygon([(6,10),(13,5),(26,5),(33,10),(36,24),(30,34),(10,34),(4,24)],fill=INK)
    for x in (6,26):
        rect(d,x,11,x+7,26,DARK,INK)
        rect(d,x+1,12,x+6,14,EDGE)
        rect(d,x+1,17,x+6,22,RUST,INK)
    rect(d,13,8,26,30,STEEL,INK)
    rect(d,15,9,24,12,EDGE)
    rect(d,15,14,24,17,DARK,INK)
    rect(d,17,15,22,16,RED)
    for x in (11,24):
        rect(d,x,18,x+5,25,INK)
        rect(d,x+1,19,x+4,24,AMBER if i else RED)
        rect(d,x+2,20,x+3,22,'#fff0b7')
    rect(d,18,18,21,27,'#314247',INK)
    rect(d,17,27,22,29,TEAL)
    for x in (10,23): rect(d,x,30,x+7,35,DARK,INK)
    d.polygon([(16,6),(20,2),(24,6),(20,10)],fill=AMBER,outline=INK)

for name,fn,n,size,anchor in [
    ('drone_swarmer',drone,4,(24,24),(12,12)),
    ('sentry_ranged',sentry,2,(24,24),(12,12)),
    ('enforcer_heavy',heavy,3,(32,32),(16,16)),
    ('warden_boss',boss,2,(40,40),(20,20))]:
    for i in range(n):
        frame(f'enemy.{name}.{i}',size,lambda d,fn=fn,i=i:fn(d,i),anchor,True)
frame('enemy.ko',(16,8),lambda d:(rect(d,1,3,14,6,DARK,INK),rect(d,4,2,10,4,STEEL,INK)),(8,4))

# Stable shelf packing with a transparent 1px gutter on all sides.
W=256
atlas=Image.new('RGBA',(W,512))
meta={}
x=y=1
row_h=0
for name,(im,anchor) in sorted(frames.items(),key=lambda kv:-kv[1][0].height):
    w,h=im.size
    if x+w+1>W:
        x=1
        y+=row_h
        row_h=0
    assert y+h<atlas.height, 'atlas overflow'
    atlas.paste(im,(x,y))
    meta[name]=dict(x=x,y=y,w=w,h=h,ax=anchor[0],ay=anchor[1])
    x+=w+2
    row_h=max(row_h,h+2)
height=1
while height<y+row_h: height*=2
atlas=atlas.crop((0,0,W,height))
out=ROOT/'public/assets/atlas/industrial-v1.png'
out.parent.mkdir(parents=True,exist_ok=True)
atlas.save(out,optimize=True)
manifest={'version':1,'image':'assets/atlas/industrial-v1.png','width':W,'height':height,'frames':meta}
ts=ROOT/'src/game/engine/atlasManifest.ts'
ts.write_text('// Generated by tools/build_industrial_atlas.py; do not edit.\nexport const INDUSTRIAL_ATLAS = '+json.dumps(manifest,separators=(',',':'))+';\n')
print(f'{len(meta)} frames | {W}x{height} | {out.stat().st_size} bytes')
