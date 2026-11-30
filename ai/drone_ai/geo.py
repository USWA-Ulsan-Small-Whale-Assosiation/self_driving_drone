"""Where a detected object is on the map, estimated from one camera frame."""
import math

EARTH_RADIUS_M = 6371000.


def target_position(position, heading_deg, bbox_xyxy, image_width, hfov_deg, depth_m):
    """Estimated location of the object in `bbox_xyxy`, or None if it cannot be worked out.

    `position` is the camera's {'lat', 'lng'}, `heading_deg` the compass direction the
    camera faces (0 = north), `depth_m` the object's depth along the camera axis.
    The object's bearing is the heading plus its horizontal angle in the picture.
    Assumes a level camera; accuracy is limited by the position fix, the heading and
    the monocular depth estimate.
    """
    if position is None or heading_deg is None or depth_m is None:
        return None
    if not (math.isfinite(depth_m) and depth_m > 0 and image_width > 0 and 0 < hfov_deg < 180):
        return None
    centre = (bbox_xyxy[0] + bbox_xyxy[2]) / 2
    offset = math.atan((centre / image_width * 2 - 1) * math.tan(math.radians(hfov_deg) / 2))
    bearing = (heading_deg + math.degrees(offset)) % 360
    ground = depth_m / math.cos(offset)
    north = ground * math.cos(math.radians(bearing))
    east = ground * math.sin(math.radians(bearing))
    lat = position['lat'] + math.degrees(north / EARTH_RADIUS_M)
    lng = position['lng'] + math.degrees(east / (EARTH_RADIUS_M * math.cos(math.radians(position['lat']))))
    return dict(lat=round(lat, 7), lng=round(lng, 7), distance_m=round(ground, 1), bearing_deg=round(bearing) % 360)
