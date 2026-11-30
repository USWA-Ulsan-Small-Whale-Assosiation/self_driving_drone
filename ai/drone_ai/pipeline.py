from pathlib import Path
import hashlib, os, time
import numpy as np
from .decision import indoor_regions, regions, decide, merge
from .depth_estimation import MetricDepth, estimate_box_depth
ROOT=Path(__file__).resolve().parents[1]
os.environ.setdefault('YOLO_CONFIG_DIR',str(ROOT/'.cache'))
os.environ.setdefault('YOLO_OFFLINE','true')

class Pipeline:
    def __init__(self):
        import torch
        from ultralytics import YOLO
        self.device=os.getenv('DEVICE','auto')
        if self.device=='auto': self.device='cuda:0' if torch.cuda.is_available() else ('mps' if torch.backends.mps.is_available() else 'cpu')
        self.mode=os.getenv('DEPTH_MODE','indoor')
        if self.mode not in ('indoor','outdoor'): raise ValueError('DEPTH_MODE must be indoor or outdoor')
        expected={'objects.pt':'740dddae6ee033a3ca6a570ccb41655bcbeb32a40fa8c0847de4596366f9e4da','person.pt':'0023c01ce4f81cf1724a6032966b603bee1ac0d2bdc732035aece75c4e14dcd4'}
        self.models={}
        for name,digest in expected.items():
            p=ROOT/'models'/name
            if hashlib.sha256(p.read_bytes()).hexdigest()!=digest: raise ValueError('Model hash mismatch: '+name)
            self.models[name]=YOLO(str(p))
        if len(self.models['objects.pt'].names)!=365 or self.models['person.pt'].names!={0:'person'}: raise ValueError('Unexpected model classes')
        self.depth=MetricDepth(self.mode,self.device,int(os.getenv('DEPTH_SIZE','518')),float(os.environ['DEPTH_SCALE']) if os.getenv('DEPTH_SCALE') else None)
        self.hashes=expected

    def analyze(self,image,telemetry,captured_at,frame_id):
        started=time.perf_counter()
        outputs={}; truncated=False
        for name,model in self.models.items():
            r=model.predict(image,device=self.device,imgsz=640,conf=.35,max_det=1000,verbose=False)[0]
            truncated=truncated or len(r.boxes)>=1000
            outputs[name]=[{'class_id':int(c),'name':r.names[int(c)],'confidence':round(s,5),'bbox_xyxy':[round(v,2) for v in b],'source_model':name}
                for b,s,c in zip(r.boxes.xyxy.cpu().tolist(),r.boxes.conf.cpu().tolist(),r.boxes.cls.cpu().tolist())]
        depth=self.depth.predict(np.asarray(image)[:,:,::-1].copy())
        sectors=indoor_regions(depth,self.depth.trained_limit) if self.mode=="indoor" else regions(depth,self.depth.max_depth)
        detections=merge(outputs['objects.pt'],outputs['person.pt'])
        for d in detections: d.update(estimate_box_depth(depth,d['bbox_xyxy'],self.depth.max_depth))
        now=time.time()
        decision=decide(sectors,telemetry,captured_at,now,not truncated)
        return {'schema_version':'1.0','status':'ok','frame_id':frame_id,'captured_at_unix_s':captured_at,'processed_at_unix_s':now,
                'image_size':{'width':image.width,'height':image.height},'person_count':sum(d['name'].lower()=='person' for d in detections),
                'detection_count':len(detections),'detections':detections,'depth_regions':sectors,'depth_model':self.depth.metadata,
                'model_sha256':self.hashes,'detection_limit_reached':truncated,'decision':decision,
                'inference_ms':round((time.perf_counter()-started)*1000,1),'flight_control_enabled':False}
