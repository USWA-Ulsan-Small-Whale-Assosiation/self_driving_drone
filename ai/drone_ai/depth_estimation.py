"""Metric depth estimation. ROI depth is not a calibrated object range sensor."""
from pathlib import Path
import json
import sys
import hashlib
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'models/depth-anything-v2'
CALIBRATION = ROOT / 'depth_calibration.json'


def fit_scale(points):
    """Least-squares scale through the origin for (true_m, predicted_m) pairs."""
    return sum(t*p for t,p in points)/sum(p*p for _,p in points)


def saved_scale(sha256, input_size):
    """Scale measured by drone_ai.calibrate_depth, only if it was measured for this checkpoint and input size."""
    try:
        saved=json.loads(CALIBRATION.read_text())
    except (OSError, ValueError):
        return None
    if saved.get('sha256')!=sha256 or saved.get('input_size')!=input_size:
        print('거리 보정값이 다른 모델·입력 크기로 잰 것이라 쓰지 않습니다. drone_ai.calibrate_depth를 다시 실행하세요.',file=sys.stderr)
        return None
    return float(saved['scale'])


def estimate_box_depth(depth, xyxy, max_depth):
    """Median of the central 50% ROI; avoid edges/background, without claiming segmentation."""
    h, w = depth.shape
    coords = np.asarray(xyxy, dtype=float)
    empty = {'estimated_distance_m': None, 'depth_status': 'unavailable',
             'distance_kind': 'camera_axis_depth', 'distance_method': 'central_50pct_roi_median',
             'depth_spread_iqr_m': None, 'depth_valid_fraction': 0.0, 'depth_roi_xyxy': None}
    if coords.shape != (4,) or not np.isfinite(coords).all():
        return empty
    x1,y1,x2,y2=coords
    x1,x2=np.clip([x1,x2],0,w); y1,y2=np.clip([y1,y2],0,h)
    if x2 <= x1 or y2 <= y1:
        return empty
    dx,dy=(x2-x1)*.25,(y2-y1)*.25
    a,b,c,d=int(np.floor(x1+dx)),int(np.floor(y1+dy)),int(np.ceil(x2-dx)),int(np.ceil(y2-dy))
    roi=depth[b:d,a:c]
    valid=np.isfinite(roi)&(roi>0)&(roi<max_depth*.98)
    fraction=float(valid.mean()) if roi.size else 0.0
    empty.update(depth_valid_fraction=round(fraction,4),depth_roi_xyxy=[a,b,c,d])
    if valid.sum()<16 or fraction<.5:
        return empty
    values=roi[valid]
    q25,median,q75=np.percentile(values,[25,50,75])
    return dict(empty, estimated_distance_m=round(float(median),3),
                depth_spread_iqr_m=round(float(q75-q25),3),depth_status='estimated_uncalibrated')


class MetricDepth:
    def __init__(self, mode, device='cpu', input_size=None, scale=None):
        import torch
        self.torch=torch
        self.device=device
        import cv2
        if input_size is None:
            input_size = 378 if mode == "indoor" else 518
        self.input_size=input_size
        self.mode=mode
        model_max_depth=20.0 if mode=='indoor' else 80.0
        manifest=json.loads((ASSETS/'manifest.json').read_text())
        entry=manifest['models'][mode]
        path=ASSETS/entry['file']
        digest=hashlib.sha256()
        with path.open('rb') as f:
            for chunk in iter(lambda:f.read(8*1024*1024),b''):digest.update(chunk)
        if digest.hexdigest()!=entry['sha256']:
            raise ValueError('거리 추정 모델 파일 검증 실패: '+str(path))
        # Monocular metric depth is off by a roughly constant factor on a camera whose
        # field of view differs from the training cameras, so one measured scale fixes most of it.
        measured=saved_scale(entry['sha256'],input_size) if scale is None else None
        self.scale=float(scale if scale is not None else measured or 1.)
        if not np.isfinite(self.scale) or not .1<=self.scale<=10:
            raise ValueError('거리 보정 배율은 0.1~10 사이여야 합니다.')
        # Everything downstream sees scaled metres, so the range limits scale with it.
        self.max_depth=model_max_depth*self.scale
        self.trained_limit=(10. if mode=='indoor' else model_max_depth)*self.scale
        sys.path.insert(0,str(ROOT/'vendor/depth_anything_v2_metric/metric_depth'))
        from depth_anything_v2.dpt import DepthAnythingV2
        from depth_anything_v2.util.transform import Resize,NormalizeImage,PrepareForNet
        self.transforms=[Resize(width=input_size,height=input_size,resize_target=False,
                                keep_aspect_ratio=True,ensure_multiple_of=14,resize_method='lower_bound',image_interpolation_method=cv2.INTER_AREA if mode=="indoor" else cv2.INTER_CUBIC),
                         NormalizeImage(mean=[.485,.456,.406],std=[.229,.224,.225]),PrepareForNet()]
        self.model=DepthAnythingV2(encoder='vitl',features=256,out_channels=[256,512,1024,1024],max_depth=model_max_depth)
        self.model.load_state_dict(torch.load(path,map_location='cpu',weights_only=True),strict=True)
        self.model.to(device).eval()
        self.metadata={'model':'Depth Anything V2 Metric Large','environment':mode,
                       'checkpoint':path.name,'model_path':str(path),'sha256':entry['sha256'],'max_depth_m':self.max_depth,
                       'input_size':input_size,'distance_kind':'camera_axis_depth',
                       'depth_scale':round(self.scale,4),'calibrated':scale is None and measured is not None,'note':'Central box region may include background/occluders. Not Euclidean range, ground-truth distance, or flight-control input.'}

    def predict(self, frame):
        import cv2
        h,w=frame.shape[:2]
        if max(h,w)/min(h,w)>3:
            raise ValueError('거리 추정은 가로세로 비율 3:1 이내 영상으로 테스트해 주세요.')
        sample={'image':cv2.cvtColor(frame,cv2.COLOR_BGR2RGB)/255.0}
        for transform in self.transforms:sample=transform(sample)
        tensor=self.torch.from_numpy(sample['image']).unsqueeze(0).to(self.device)
        with self.torch.inference_mode():
            output=self.model(tensor)
            output=self.torch.nn.functional.interpolate(output[:,None],(h,w),mode='bilinear',align_corners=True)[0,0]
        return output.float().cpu().numpy()*np.float32(self.scale)

    def annotate(self, frame, detections, depth):
        import cv2
        occupied=[]
        scale=max(.5,min(1.1,frame.shape[1]/1280*.7))
        thickness=max(1,round(scale*2))
        for item in detections:
            x1,y1,x2,y2=map(int,item['xyxy'])
            cv2.rectangle(frame,(x1,y1),(x2,y2),(0,220,255),thickness+1)
        for item in detections:
            item.update(estimate_box_depth(depth,item['xyxy'],self.max_depth))
            x1,y1,x2,y2=map(int,item['xyxy'])
            value=item['estimated_distance_m']
            distance=f'~{value:.1f} m' if value is not None else 'distance unavailable'
            label=f"{item['name']} {item['confidence']:.2f} | {distance}"
            (tw,th),baseline=cv2.getTextSize(label,cv2.FONT_HERSHEY_SIMPLEX,scale,thickness)
            if tw+12>frame.shape[1]:
                scale2=scale*(frame.shape[1]-12)/(tw+12)
                (tw,th),baseline=cv2.getTextSize(label,cv2.FONT_HERSHEY_SIMPLEX,scale2,thickness)
            else:scale2=scale
            boxh=th+baseline+12
            x=max(0,min(x1,frame.shape[1]-tw-12))
            y=max(36,min(y1-boxh,frame.shape[0]-boxh))
            for _ in range(len(occupied)+1):
                if not any(x<r[2] and x+tw+12>r[0] and y<r[3] and y+boxh>r[1] for r in occupied):break
                y=y-boxh-3 if y-boxh-3>=36 else min(y+boxh+3,frame.shape[0]-boxh)
            rect=(x,y,x+tw+12,y+boxh);occupied.append(rect)
            cv2.rectangle(frame,(x,y),(rect[2],rect[3]),(20,20,20),-1)
            cv2.putText(frame,label,(x+6,y+th+6),cv2.FONT_HERSHEY_SIMPLEX,scale2,(0,255,255),thickness,cv2.LINE_AA)
        return frame

    def preview(self, depth):
        import cv2
        valid=np.nan_to_num(depth,nan=self.max_depth,posinf=self.max_depth,neginf=0)
        gray=(np.clip(valid/self.max_depth,0,1)*255).astype(np.uint8)
        return cv2.applyColorMap(255-gray,cv2.COLORMAP_TURBO)
