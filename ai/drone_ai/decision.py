"""Experimental camera-frame proposals. Never a flight-controller command.

Actions: HOLD, MOVE_FORWARD, and when the front is blocked AVOID_LEFT / AVOID_RIGHT
(sidestep) or CLIMB (gain altitude), whichever direction is clearest.
"""
import math
import numpy as np

UP_ROWS = 1/3      # share of the picture height (from the top) checked before a climb
AVOID_MARGIN_M = .5  # an escape direction must be this much clearer than the stop threshold
AVOID_STEP_M = .5  # size of one suggested sidestep or climb


def regions(depth, maximum):
    h,w=depth.shape
    out={}
    # Include the full height: no YOLO detection required (e.g. a wall).
    for name,a,b in [('left',0,.33),('front',.33,.67),('right',.67,1)]:
        roi=depth[:,int(a*w):int(b*w)]
        valid=np.isfinite(roi)&(roi>0)&(roi<.98*maximum)
        coverage=float(valid.mean()) if roi.size else 0
        out[name]={'valid_fraction':round(coverage,4),'depth_p05_m':round(float(np.percentile(roi[valid],5)),3) if valid.any() else None}
    # 'up': the top third of the front column, i.e. what the drone would fly into
    # if it climbed over a front obstacle. It overlaps 'front' on purpose.
    roi=depth[:int(UP_ROWS*h),int(.33*w):int(.67*w)]
    valid=np.isfinite(roi)&(roi>0)&(roi<.98*maximum)
    out['up']={'valid_fraction':round(float(valid.mean()) if roi.size else 0,4),'depth_p05_m':round(float(np.percentile(roi[valid],5)),3) if valid.any() else None}
    return out


def indoor_regions(depth, limit=10.):
    # Depths beyond the model's trained range (`limit`, in the same scaled metres
    # as `depth`) are treated as missing. A locally missing patch or a small nearby surface can
    # be hidden by a whole-sector percentile.
    bounded = np.where(depth <= limit, depth, np.nan)
    out = regions(bounded, math.inf)
    h, w = depth.shape
    for name, rows, start, end, bands in [('left', h, 0, .33, 4), ('front', h, .33, .67, 4), ('right', h, .67, 1, 4),
                                          ('up', int(UP_ROWS*h), .33, .67, 2)]:
        roi = bounded[:rows, int(start*w):int(end*w)]
        nearest = math.inf
        coverage = 1.
        for band in np.array_split(roi, bands, axis=0):
            for tile in np.array_split(band, 4, axis=1):
                valid = np.isfinite(tile) & (tile > 0)
                coverage = min(coverage, float(valid.mean()) if tile.size else 0.)
                if valid.any():
                    nearest = min(nearest, float(np.percentile(tile[valid], 5)))
        out[name].update(nearest_tile_p05_m=nearest if math.isfinite(nearest) else None,
                         min_tile_valid_fraction=coverage)
    return out


def decide(sectors, telemetry, captured_at, now, perception_ok=True):
    result={'action':'HOLD','reason':'unknown','execute':False,'coordinate_frame':'camera_image',
            'suggested_speed_mps':0.,'suggested_yaw_deg':None,'suggested_lateral_m':None,'suggested_climb_m':None,
            'requires_flight_controller_validation':True,'depth_calibrated':False,
            'generated_at_unix_s':now,'expires_at_unix_s':now+0.5}
    def hold(reason):
        return dict(result,reason=reason)
    if not perception_ok: return hold('perception_failed')
    if not math.isfinite(captured_at) or not 0 <= now-captured_at <= 2: return hold('stale_or_future_frame')
    try:
        ts=float(telemetry['timestamp_unix_s']); speed=float(telemetry['speed_mps'])
        if not all(map(math.isfinite,[ts,speed])) or not 0 <= now-ts <= 2 or not 0 <= speed <= 10: return hold('invalid_or_stale_telemetry')
    except (KeyError,TypeError,ValueError): return hold('missing_telemetry')
    if telemetry.get('flight_state')!='flying': return hold('not_flying')
    if telemetry.get('position_valid') is not True: return hold('position_unavailable')
    distances = {}
    for name in ('left', 'front', 'right'):
        sector = sectors.get(name, {})
        coverage = sector.get('min_tile_valid_fraction', sector.get('valid_fraction'))
        distance = sector.get('nearest_tile_p05_m', sector.get('depth_p05_m'))
        if not isinstance(coverage, (int, float)) or not .9 <= coverage <= 1:
            return hold('insufficient_depth')
        if not isinstance(distance, (int, float)) or not math.isfinite(distance) or distance <= 0:
            return hold('insufficient_depth')
        distances[name] = distance
    # Experimental margins, not calibrated braking guarantees.
    threshold=1.5+speed*.5+speed*speed/(2*.5)
    result['stop_threshold_m']=round(threshold,3)
    if min(distances.values())<.75: return dict(result,reason='near_obstacle')
    if distances['front']<=threshold:
        # Front is blocked: propose going around or over instead of only holding.
        # A direction qualifies when its nearest surface is clearly beyond the stop
        # threshold; the clearest one wins (left, right, then up on a tie).
        clearance={name:distances[name] for name in ('left','right')}
        up=sectors.get('up',{})
        up_cover=up.get('min_tile_valid_fraction',up.get('valid_fraction'))
        up_dist=up.get('nearest_tile_p05_m',up.get('depth_p05_m'))
        if isinstance(up_cover,(int,float)) and .9<=up_cover<=1 and isinstance(up_dist,(int,float)) and math.isfinite(up_dist) and up_dist>0:
            clearance['up']=up_dist
        result=dict(result,reason='front_obstacle',avoidance_clearance_m={k:round(v,3) for k,v in clearance.items()})
        best=max(clearance,key=clearance.get)
        if clearance[best]<=threshold+AVOID_MARGIN_M:
            return dict(result,avoidance=None)  # boxed in: HOLD
        if best=='up':
            return dict(result,action='CLIMB',avoidance='up',suggested_climb_m=AVOID_STEP_M)
        return dict(result,action='AVOID_LEFT' if best=='left' else 'AVOID_RIGHT',avoidance=best,
                    suggested_lateral_m=-AVOID_STEP_M if best=='left' else AVOID_STEP_M)
    return dict(result,action='MOVE_FORWARD',reason='front_depth_above_experimental_margin',suggested_speed_mps=.2)


def iou(a,b):
    x=max(0,min(a[2],b[2])-max(a[0],b[0])); y=max(0,min(a[3],b[3])-max(a[1],b[1]))
    inter=x*y
    return inter/max(1e-9,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-inter)


def merge(objects, people):
    # Prefer person-specialist boxes; unmatched Objects365 people are retained.
    merged=[dict(x) for x in people]
    for d in objects:
        if d['name'].lower()=='person' and any(p['name'].lower()=='person' and iou(d['bbox_xyxy'],p['bbox_xyxy'])>=.5 for p in merged): continue
        merged.append(dict(d))
    return merged
