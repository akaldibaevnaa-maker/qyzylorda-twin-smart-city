"""Weighted pedestrian & multimodal transit graph routing engine."""

import heapq
import math
from typing import Dict, List, Tuple, Optional, Any

EARTH_RADIUS_M = 6371000.0
DEFAULT_WALK_SPEED_MPS = 1.25  # 75 m/min
BARRIER_LAT = 44.8485  # pr. Nazarbayev divided arterial centerline


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    """Great-circle distance in meters between two WGS84 points."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    return 2.0 * EARTH_RADIUS_M * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def parse_hhmm_to_min(hhmm: str) -> int:
    """Parse HH:MM string into minutes since midnight."""
    try:
        parts = hhmm.strip().split(":")
        return int(parts[0]) * 60 + int(parts[1])
    except Exception:
        return 7 * 60 + 45


class PedestrianGraph:
    """Weighted undirected pedestrian network supporting sidewalks, streets, and crossings."""

    def __init__(self) -> None:
        self.nodes: Dict[str, Tuple[float, float]] = {}
        self.adj: Dict[str, List[Tuple[str, float, float, str]]] = {}
        # adj[u] = [(v, weight_sec, distance_m, link_type)]
        self.edges: List[Dict[str, Any]] = []

    def add_node(self, node_id: str, lon: float, lat: float) -> None:
        self.nodes[node_id] = (lon, lat)
        if node_id not in self.adj:
            self.adj[node_id] = []

    def add_edge(
        self,
        u: str,
        v: str,
        u_coord: Tuple[float, float],
        v_coord: Tuple[float, float],
        speed_mps: float = DEFAULT_WALK_SPEED_MPS,
        penalty_sec: float = 0.0,
        link_type: str = "sidewalk",
    ) -> None:
        if u not in self.nodes:
            self.add_node(u, u_coord[0], u_coord[1])
        if v not in self.nodes:
            self.add_node(v, v_coord[0], v_coord[1])

        dist_m = haversine_m(u_coord[0], u_coord[1], v_coord[0], v_coord[1])
        weight_sec = (dist_m / max(speed_mps, 0.5)) + penalty_sec
        self.adj[u].append((v, weight_sec, dist_m, link_type))
        self.adj[v].append((u, weight_sec, dist_m, link_type))
        self.edges.append({
            "u": u,
            "v": v,
            "u_coord": u_coord,
            "v_coord": v_coord,
            "dist_m": dist_m,
            "weight_sec": weight_sec,
            "link_type": link_type,
        })

    def snap_point(
        self, lon: float, lat: float, respect_barrier: bool = True
    ) -> Tuple[Optional[str], float]:
        """Find nearest graph node without crossing the arterial barrier if respect_barrier=True."""
        best_id: Optional[str] = None
        best_dist = float("inf")
        is_north = lat >= BARRIER_LAT

        for nid, (nlon, nlat) in self.nodes.items():
            if respect_barrier:
                node_north = nlat >= BARRIER_LAT
                if is_north != node_north:
                    continue
            d = haversine_m(lon, lat, nlon, nlat)
            if d < best_dist:
                best_dist = d
                best_id = nid

        if best_id is None and respect_barrier:
            return self.snap_point(lon, lat, respect_barrier=False)
        return best_id, best_dist

    def dijkstra(self, start_node: str) -> Tuple[Dict[str, float], Dict[str, Optional[str]], Dict[str, float]]:
        """Run Dijkstra from start_node returning (time_sec, prev_node, dist_m)."""
        dist_sec: Dict[str, float] = {start_node: 0.0}
        dist_m: Dict[str, float] = {start_node: 0.0}
        prev: Dict[str, Optional[str]] = {start_node: None}
        pq: List[Tuple[float, str]] = [(0.0, start_node)]

        while pq:
            cur_t, u = heapq.heappop(pq)
            if cur_t > dist_sec.get(u, float("inf")):
                continue
            for v, w_sec, seg_m, _ in self.adj.get(u, []):
                nt = cur_t + w_sec
                if nt < dist_sec.get(v, float("inf")):
                    dist_sec[v] = nt
                    dist_m[v] = dist_m[u] + seg_m
                    prev[v] = u
                    heapq.heappush(pq, (nt, v))

        return dist_sec, prev, dist_m

    def shortest_path(
        self, lon1: float, lat1: float, lon2: float, lat2: float
    ) -> Dict[str, Any]:
        """Compute shortest pedestrian path between two WGS84 points."""
        n1, snap1_m = self.snap_point(lon1, lat1)
        n2, snap2_m = self.snap_point(lon2, lat2)
        if not n1 or not n2:
            return {"reachable": False, "time_min": 999.0, "distance_m": 0.0, "coordinates": []}

        dist_sec, prev, dist_m = self.dijkstra(n1)
        if n2 not in dist_sec:
            return {"reachable": False, "time_min": 999.0, "distance_m": 0.0, "coordinates": []}

        # Reconstruct node path
        node_seq: List[str] = []
        cur: Optional[str] = n2
        while cur is not None:
            node_seq.append(cur)
            cur = prev.get(cur)
        node_seq.reverse()

        coords: List[List[float]] = [[lon1, lat1]]
        for nid in node_seq:
            nlon, nlat = self.nodes[nid]
            coords.append([nlon, nlat])
        coords.append([lon2, lat2])

        snap_sec = (snap1_m + snap2_m) / DEFAULT_WALK_SPEED_MPS
        total_sec = dist_sec[n2] + snap_sec
        total_m = dist_m[n2] + snap1_m + snap2_m

        return {
            "reachable": True,
            "time_min": round(total_sec / 60.0, 2),
            "distance_m": round(total_m, 1),
            "coordinates": coords,
            "node_count": len(node_seq),
        }

    def compute_isochrones(
        self,
        origin_lon: float,
        origin_lat: float,
        thresholds_min: List[int] = (5, 10, 15, 20),
    ) -> List[Dict[str, Any]]:
        """Compute true graph-based walking isochrone polygons around an origin."""
        start_node, snap_m = self.snap_point(origin_lon, origin_lat)
        if not start_node:
            return []

        snap_sec = snap_m / DEFAULT_WALK_SPEED_MPS
        dist_sec, _, _ = self.dijkstra(start_node)

        # Build convex hull / buffered corridor polygon per threshold from reachable edge samples
        features: List[Dict[str, Any]] = []
        for t_min in sorted(thresholds_min, reverse=True):
            limit_sec = t_min * 60.0 - snap_sec
            if limit_sec <= 0:
                continue

            pts: List[Tuple[float, float]] = [(origin_lon, origin_lat)]
            for edge in self.edges:
                tu = dist_sec.get(edge["u"], float("inf"))
                tv = dist_sec.get(edge["v"], float("inf"))
                ux, uy = edge["u_coord"]
                vx, vy = edge["v_coord"]

                if tu <= limit_sec and tv <= limit_sec:
                    pts.append((ux, uy))
                    pts.append((vx, vy))
                elif tu <= limit_sec < tv:
                    rem = max(0.0, min(1.0, (limit_sec - tu) / max(edge["weight_sec"], 1.0)))
                    pts.append((ux, uy))
                    pts.append((ux + (vx - ux) * rem, uy + (vy - uy) * rem))
                elif tv <= limit_sec < tu:
                    rem = max(0.0, min(1.0, (limit_sec - tv) / max(edge["weight_sec"], 1.0)))
                    pts.append((vx, vy))
                    pts.append((vx + (ux - vx) * rem, vy + (uy - vy) * rem))

            if len(pts) < 3:
                # Small circle around origin when only local node reachable
                r_lon = 0.0010
                r_lat = 0.0007
                pts = [
                    (origin_lon + r_lon * math.cos(a), origin_lat + r_lat * math.sin(a))
                    for a in [i * math.pi / 6 for i in range(12)]
                ]

            # Pad points slightly (sidewalk catchment buffer ~65m) and take convex hull
            padded: List[Tuple[float, float]] = []
            pad_lon = 0.00085
            pad_lat = 0.00060
            for px, py in pts:
                for dx, dy in [(-pad_lon, 0), (pad_lon, 0), (0, -pad_lat), (0, pad_lat)]:
                    # Keep barrier discipline if edge is right beside Nazarbayev
                    cand_y = py + dy
                    if py >= BARRIER_LAT and cand_y < BARRIER_LAT:
                        cand_y = BARRIER_LAT + 0.0001
                    elif py < BARRIER_LAT and cand_y >= BARRIER_LAT:
                        cand_y = BARRIER_LAT - 0.0001
                    padded.append((px + dx, cand_y))

            hull = _convex_hull(padded)
            if len(hull) >= 3:
                hull.append(hull[0])
                features.append({
                    "type": "Feature",
                    "properties": {"minutes": t_min},
                    "geometry": {"type": "Polygon", "coordinates": [[list(p) for p in hull]]},
                })
        return features


def _convex_hull(points: List[Tuple[float, float]]) -> List[Tuple[float, float]]:
    """Monotone chain convex hull in 2D."""
    pts = sorted(set(points))
    if len(pts) <= 2:
        return pts

    def cross(o: Tuple[float, float], a: Tuple[float, float], b: Tuple[float, float]) -> float:
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower: List[Tuple[float, float]] = []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)

    upper: List[Tuple[float, float]] = []
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)

    return lower[:-1] + upper[:-1]


def build_pedestrian_graph(
    features: List[Dict[str, Any]], changes: List[Dict[str, Any]]
) -> PedestrianGraph:
    """Build PedestrianGraph from base network features + scenario changes."""
    graph = PedestrianGraph()

    for feat in features:
        ftype = feat["feature_type"]
        if ftype not in ("street", "sidewalk", "crossing"):
            continue
        coords = feat["geometry"]["coordinates"]
        props = feat.get("properties", {})
        u = props.get("u", f"{feat['id']}_u")
        v = props.get("v", f"{feat['id']}_v")
        speed = float(props.get("speed_mps", DEFAULT_WALK_SPEED_MPS))
        penalty = float(props.get("penalty_sec", 0.0))
        graph.add_edge(
            u, v,
            (coords[0][0], coords[0][1]),
            (coords[-1][0], coords[-1][1]),
            speed_mps=speed,
            penalty_sec=penalty,
            link_type=props.get("link_type", ftype),
        )

    # Apply scenario pedestrian network changes
    for idx, chg in enumerate(changes):
        ctype = chg.get("type")
        if ctype == "add_crossing":
            lon = float(chg["lon"])
            lat = float(chg.get("lat", BARRIER_LAT))
            u = chg.get("u")
            v = chg.get("v")
            if u and v and u in graph.nodes and v in graph.nodes:
                graph.add_edge(
                    u, v,
                    graph.nodes[u], graph.nodes[v],
                    speed_mps=1.15,
                    penalty_sec=float(chg.get("penalty_sec", 25.0)),
                    link_type="planned_crossing",
                )
            else:
                # Snap nearest north and south nodes and link them!
                n_north, _ = graph.snap_point(lon, BARRIER_LAT + 0.0005, respect_barrier=True)
                n_south, _ = graph.snap_point(lon, BARRIER_LAT - 0.0005, respect_barrier=True)
                if n_north and n_south:
                    mid_n = f"chg_cross_n_{idx}"
                    mid_s = f"chg_cross_s_{idx}"
                    graph.add_node(mid_n, lon, BARRIER_LAT + 0.0004)
                    graph.add_node(mid_s, lon, BARRIER_LAT - 0.0004)
                    graph.add_edge(n_north, mid_n, graph.nodes[n_north], (lon, BARRIER_LAT + 0.0004), 1.25, 0.0, "sidewalk")
                    graph.add_edge(n_south, mid_s, graph.nodes[n_south], (lon, BARRIER_LAT - 0.0004), 1.25, 0.0, "sidewalk")
                    graph.add_edge(
                        mid_s, mid_n,
                        (lon, BARRIER_LAT - 0.0004), (lon, BARRIER_LAT + 0.0004),
                        1.15, float(chg.get("penalty_sec", 25.0)), "planned_crossing",
                    )

        elif ctype == "connect_sidewalk":
            p1 = chg.get("from_coord") or [chg.get("lon1"), chg.get("lat1")]
            p2 = chg.get("to_coord") or [chg.get("lon2"), chg.get("lat2")]
            if p1 and p2 and p1[0] is not None and p2[0] is not None:
                n1, _ = graph.snap_point(float(p1[0]), float(p1[1]), respect_barrier=False)
                n2, _ = graph.snap_point(float(p2[0]), float(p2[1]), respect_barrier=False)
                u_id = f"chg_sw_u_{idx}"
                v_id = f"chg_sw_v_{idx}"
                graph.add_node(u_id, float(p1[0]), float(p1[1]))
                graph.add_node(v_id, float(p2[0]), float(p2[1]))
                if n1:
                    graph.add_edge(n1, u_id, graph.nodes[n1], (float(p1[0]), float(p1[1])), 1.25, 0.0, "sidewalk")
                if n2:
                    graph.add_edge(n2, v_id, graph.nodes[n2], (float(p2[0]), float(p2[1])), 1.25, 0.0, "sidewalk")
                graph.add_edge(u_id, v_id, (float(p1[0]), float(p1[1])), (float(p2[0]), float(p2[1])), 1.25, 0.0, "planned_sidewalk")

    return graph


def compute_transit_trip(
    graph: PedestrianGraph,
    origin_lon: float,
    origin_lat: float,
    dest_lon: float,
    dest_lat: float,
    stops_by_id: Dict[str, Dict[str, Any]],
    routes: List[Dict[str, Any]],
    departure_time: str = "07:45",
    use_schedule: bool = True,
) -> Dict[str, Any]:
    """Compute multimodal transit trip (walk -> wait -> bus ride -> walk) vs direct walk."""
    walk_direct = graph.shortest_path(origin_lon, origin_lat, dest_lon, dest_lat)
    best = {
        "mode": "walk",
        "total_min": walk_direct["time_min"],
        "walk_to_stop_min": walk_direct["time_min"],
        "wait_min": 0.0,
        "ride_min": 0.0,
        "walk_from_stop_min": 0.0,
        "route_id": None,
        "route_number": None,
        "board_stop_id": None,
        "alight_stop_id": None,
        "wait_method": "none",
    }

    dep_min = parse_hhmm_to_min(departure_time)

    for route in routes:
        props = route.get("properties", {})
        headway = float(props.get("headway_min", 12.0))
        speed_kmh = float(props.get("speed_kmh", 20.0))
        speed_m_per_min = (speed_kmh * 1000.0) / 60.0

        # Evaluate directional itineraries (forward and reverse if present)
        dirs = props.get("directions")
        itineraries = []
        if isinstance(dirs, dict):
            for dir_key in ("forward", "reverse"):
                if dir_key in dirs and len(dirs[dir_key].get("stop_ids", [])) >= 2:
                    itineraries.append((
                        dir_key,
                        dirs[dir_key]["stop_ids"],
                        dirs[dir_key].get("departures", props.get("schedule_departures", [])),
                    ))
        if not itineraries:
            s_ids = props.get("stop_ids", [])
            if len(s_ids) >= 2:
                itineraries.append(("forward", s_ids, props.get("schedule_departures", [])))

        for dir_key, stop_ids, schedule in itineraries:
            for i, b_sid in enumerate(stop_ids):
                b_stop = stops_by_id.get(b_sid)
                if not b_stop:
                    continue
                bx, by = b_stop["geometry"]["coordinates"]
                walk1 = graph.shortest_path(origin_lon, origin_lat, bx, by)
                if not walk1["reachable"]:
                    continue

                if use_schedule and schedule:
                    arrival_at_stop = dep_min + walk1["time_min"]
                    next_deps = [parse_hhmm_to_min(s) for s in schedule if parse_hhmm_to_min(s) >= arrival_at_stop]
                    if next_deps:
                        wait_min = round(next_deps[0] - arrival_at_stop, 2)
                        wait_method = "schedule"
                    else:
                        wait_min = round(headway / 2.0, 2)
                        wait_method = "headway_estimated"
                else:
                    wait_min = round(headway / 2.0, 2)
                    wait_method = "headway_estimated"

                for j in range(i + 1, len(stop_ids)):
                    a_sid = stop_ids[j]
                    a_stop = stops_by_id.get(a_sid)
                    if not a_stop:
                        continue
                    ax, ay = a_stop["geometry"]["coordinates"]

                    ride_dist_m = 0.0
                    for k in range(i, j):
                        s1 = stops_by_id.get(stop_ids[k])
                        s2 = stops_by_id.get(stop_ids[k + 1])
                        if s1 and s2:
                            c1 = s1["geometry"]["coordinates"]
                            c2 = s2["geometry"]["coordinates"]
                            ride_dist_m += haversine_m(c1[0], c1[1], c2[0], c2[1])
                    ride_min = round((ride_dist_m / max(speed_m_per_min, 100.0)) + 0.5 * (j - i), 2)

                    walk2 = graph.shortest_path(ax, ay, dest_lon, dest_lat)
                    if not walk2["reachable"]:
                        continue

                    total_min = round(walk1["time_min"] + wait_min + ride_min + walk2["time_min"], 2)
                    if total_min < best["total_min"]:
                        best = {
                            "mode": "transit",
                            "total_min": total_min,
                            "walk_to_stop_min": walk1["time_min"],
                            "wait_min": wait_min,
                            "ride_min": ride_min,
                            "walk_from_stop_min": walk2["time_min"],
                            "route_id": route["id"],
                            "route_number": props.get("route_number", route["id"]),
                            "direction": dir_key,
                            "board_stop_id": b_sid,
                            "alight_stop_id": a_sid,
                            "wait_method": wait_method,
                        }

    return best
