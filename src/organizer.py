"""Run once per collection. The only model-specific settings live in configuration."""
import json, re, shutil, time
from pathlib import Path
from datetime import datetime
import numpy as np
import pandas as pd
from PIL import Image, ImageDraw, ImageOps
from .components import ROOT, create

EXTENSIONS={'.jpg','.jpeg','.png','.webp','.bmp','.heic','.heif','.tif','.tiff'}

def configure(config):
    return (create(config['detector']),create(config['aligner']),create(config['embedder']),
            {name:create(spec) for name,spec in config['modes'].items()})

def group_labels(labels,n):
    labels=np.asarray(labels)
    if labels.shape!=(n,) or labels.dtype.kind not in 'iu':
        raise ValueError('Return one integer label per face')
    ids,counts=np.unique(labels,return_counts=True)
    groups={k:f'Person_{i:03}' for i,k in enumerate(
        [k for k,count in zip(ids,counts) if k>=0 and count>1],1)}
    return [groups.get(k,'Unassigned') for k in labels]

def sheets(out,rows,mode, *, folders_only=False):
    from itertools import groupby
    for folder,items in groupby(sorted(rows,key=lambda r:r[mode]),key=lambda r:r[mode]):
        items=list(items)
        person=out/mode/folder
        include_identity=folder.startswith('Person_') and person.is_dir()
        if folders_only and not include_identity:
            continue
        for offset in range(0,len(items),48):
            page=items[offset:offset+48]
            sheet=Image.new('RGB',(min(len(page),8)*120,((len(page)+7)//8)*140),'#18283a')
            draw=ImageDraw.Draw(sheet)
            for i,row in enumerate(page):
                x,y=i%8*120,i//8*140
                with Image.open(out/'aligned'/f"{row['face']}.png") as crop:
                    sheet.paste(ImageOps.fit(crop,(112,112)),(x+4,y+4))
                draw.text((x+4,y+118),row['face'],fill='white')
            if not folders_only:
                sheet.save(out/'previews'/f'{mode}_{folder}_{1+offset//48}.jpg',quality=90)
            if include_identity:
                filename='Identity.jpg' if offset==0 else f'Identity_{1+offset//48:02}.jpg'
                target=person/filename
                if not target.exists():
                    with target.open('xb') as stream:
                        sheet.save(stream,format='JPEG',quality=95,subsampling=0)

def organize(config,source=ROOT/'input_photos',destination=ROOT/'results',components=None):
    source=Path(source).resolve()
    destination=Path(destination).resolve()
    if destination.is_relative_to(source):
        raise ValueError('Keep results outside input_photos')
    files=sorted(p for p in source.rglob('*') if p.is_file() and p.suffix.lower() in EXTENSIONS)
    if not files: raise ValueError(f'Add photographs under {source}')
    if any(p.suffix.lower() in ('.heic','.heif') for p in files):
        from pillow_heif import register_heif_opener
        register_heif_opener()
    start=time.perf_counter()
    detector,aligner,embedder,modes=components or configure(config)
    reserved={'aligned','previews','detected','faces','no_faces','source','face','box','confidence','identity','photo_id'}
    for name in modes:
        if not re.fullmatch('[a-z][a-z0-9_]*',name) or name in reserved:
            raise ValueError(f'Invalid mode name {name}')
    batch=config['batch_size']
    if batch<1: raise ValueError('Batch size must be positive')
    out=destination/datetime.now().strftime('%Y%m%d_%H%M%S_%f')
    out.mkdir(parents=True)
    for sub in ['aligned','previews','detected','no_faces',*modes]:
        (out/sub).mkdir()
    (out/'config.json').write_text(json.dumps(config,indent=2))
    rows=[]; photos=[]; crops=[]
    for num,p in enumerate(files,1):
        pid=f'img_{num:05}'
        photo=dict(photo_id=pid,source=str(p.relative_to(source)),detected=0,aligned=0,error='')
        photos.append(photo)
        try:
            with Image.open(p) as raw:
                image=ImageOps.exif_transpose(raw).convert('RGB')
        except (OSError,ValueError) as exc:
            photo['error']=str(exc)
            continue
        rgb=np.asarray(image)
        faces=detector.detect(rgb)
        photo['detected']=len(faces)
        draw=ImageDraw.Draw(image)
        for j,face in enumerate(faces,1):
            fid=f'{num:05}_{j:02}'
            try:
                crop=aligner.align(rgb,face)
            except ValueError as exc:
                photo['error']+=f'{fid} {exc} '
                continue
            crops.append(crop)
            photo['aligned']+=1
            Image.fromarray(crop).save(out/'aligned'/f'{fid}.png')
            rows.append(dict(face=fid,photo_id=pid,source=photo['source'],box=face.box,
                             confidence=face.confidence,identity=''))
            draw.rectangle(face.box,outline='#35ff99',width=4)
            draw.text(face.box[:2],fid,fill='white',stroke_width=2,stroke_fill='black')
        image.thumbnail((1600,1600))
        image.save(out/'detected'/f'{pid}.jpg')
        if not faces: shutil.copy2(p,out/'no_faces'/(pid+p.suffix))
    pd.DataFrame(photos).to_csv(out/'photos.csv',index=False)
    detected=time.perf_counter()
    X=np.concatenate([embedder.embed(np.stack(crops[i:i+batch])) for i in range(0,len(crops),batch)]) if crops else np.empty((0,0))
    if X.ndim!=2 or len(X)!=len(rows) or not np.isfinite(X).all() or not np.allclose(np.linalg.norm(X,axis=1),1,atol=.001):
        raise ValueError('Embedder must return a finite unit vector per face')
    X.setflags(write=False)
    np.save(out/'embeddings.npy',X)
    embedded=time.perf_counter()
    stats=dict(photos=len(files),faces=len(rows),group_photos=sum(p['aligned']>1 for p in photos),
               errors=sum(bool(p['error']) for p in photos),setup_detection_alignment_s=detected-start,
               embedding_s=embedded-detected,modes={})
    conflicts=[]
    for name,mode in modes.items():
        t=time.perf_counter()
        folders=group_labels(mode.cluster(X),len(rows)) if rows else []
        elapsed=time.perf_counter()-t
        copied=set()
        seen={}
        for row,folder in zip(rows,folders):
            if folder!='Unassigned':
                seen.setdefault((folder,row['photo_id']),[]).append(row['face'])
        alerts=[dict(mode=name,group=group,photo_id=pid,faces=' '.join(ids))
                for (group,pid),ids in seen.items() if len(ids)>1]
        conflicts.extend(alerts)
        for row,folder in zip(rows,folders):
            row[name]=folder
            original=source/row['source']
            target=out/name/folder/(row['photo_id']+original.suffix)
            if target not in copied:
                target.parent.mkdir(exist_ok=True)
                shutil.copy2(original,target)
                copied.add(target)
        sheets(out,rows,name)
        unmatched=folders.count('Unassigned')
        stats['modes'][name]=dict(groups=len(set(folders)-{'Unassigned'}),unassigned=unmatched,
            coverage=(len(rows)-unmatched)/max(1,len(rows)),clustering_s=elapsed,same_photo_alerts=len(alerts))
    pd.DataFrame(conflicts,columns=['mode','group','photo_id','faces']).to_csv(out/'same_photo_review.csv',index=False)
    pd.DataFrame(rows,columns=['face','photo_id','source','box','confidence','identity',*modes]).to_csv(out/'faces.csv',index=False)
    stats['total_s']=time.perf_counter()-start
    (out/'summary.json').write_text(json.dumps(stats,indent=2))
    return out
