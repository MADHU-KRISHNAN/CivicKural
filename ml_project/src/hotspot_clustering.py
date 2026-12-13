import sys
import json
import math
from collections import Counter
import numpy as np
from sklearn.cluster import DBSCAN

EARTH_RADIUS_METERS = 6371000.0
TERMINAL_STATUSES = {"Resolved", "Closed", "Rejected"}

DEFAULT_CATEGORY_DEPT = {
    "SANITATION_HYGIENE": "Sanitation Board",
    "SERVICE_DELIVERY": "Electrical & Lighting Cell",
    "INFRASTRUCTURE_SAFETY": "Public Works Dept (PWD)",
    "ADMINISTRATIVE": "Public Relations & Grievance Cell",
    "CORRUPTION_ABUSE": "Vigilance & Anti-Corruption Bureau",
    "POLICY_SYSTEMIC": "Public Works Dept (PWD)",
}


def haversine_meters(lat1, lng1, lat2, lng2):
    """Compute exact Haversine distance in meters between two WGS84 points."""
    phi1, lam1, phi2, lam2 = map(math.radians, [lat1, lng1, lat2, lng2])
    dphi = phi2 - phi1
    dlam = lam2 - lam1
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2.0) ** 2
    return 2.0 * EARTH_RADIUS_METERS * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def extract_lat_lng(report):
    lat = report.get("latitude")
    lng = report.get("longitude")
    if lat is None or lng is None:
        loc = report.get("location") or {}
        coords = loc.get("coordinates")
        if isinstance(coords, (list, tuple)) and len(coords) >= 2:
            lng = coords[0]
            lat = coords[1]
    try:
        lat = float(lat)
        lng = float(lng)
    except (TypeError, ValueError):
        return None
    if not (math.isfinite(lat) and math.isfinite(lng)):
        return None
    if lat == 0.0 and lng == 0.0:
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
        return None
    return lat, lng


def extract_address(report):
    if report.get("address"):
        return str(report["address"]).strip()
    loc = report.get("location") or {}
    if loc.get("address"):
        return str(loc["address"]).strip()
    return ""


def compute_risk_score(report_count, extra_confirmations, avg_priority, unresolved_count, breached_count):
    volume_component = min(100.0, report_count * 16.0 + extra_confirmations * 6.0)
    priority_component = max(0.0, min(100.0, float(avg_priority)))
    unresolved_ratio = (unresolved_count / max(1, report_count)) * 100.0
    breach_component = min(100.0, breached_count * 40.0)

    raw = (
        0.30 * volume_component
        + 0.35 * priority_component
        + 0.15 * unresolved_ratio
        + 0.20 * breach_component
    )
    score = round(max(0.0, min(100.0, raw)), 2)
    if score >= 75.0:
        severity = "CRITICAL"
    elif score >= 55.0:
        severity = "HIGH"
    else:
        severity = "MODERATE"
    return score, severity


def run_dbscan_partition(records, category_label, eps_meters=150.0, min_samples=3):
    if not records:
        return []

    coords_deg = np.array([[r["_lat"], r["_lng"]] for r in records], dtype=np.float64)
    coords_rad = np.radians(coords_deg)
    weights = np.array(
        [1.0 + float(r.get("multiCitizenConfirmations") or 0) for r in records],
        dtype=np.float64,
    )

    eps_rad = float(eps_meters) / EARTH_RADIUS_METERS
    db = DBSCAN(eps=eps_rad, min_samples=int(min_samples), metric="haversine", algorithm="ball_tree")
    labels = db.fit_predict(coords_rad, sample_weight=weights)

    clusters = []
    unique_labels = sorted(lbl for lbl in set(labels) if lbl != -1)

    for cluster_idx in unique_labels:
        member_indices = [i for i, lbl in enumerate(labels) if lbl == cluster_idx]
        members = [records[i] for i in member_indices]
        if not members:
            continue

        # Weighted centroid (slightly emphasizing multi-confirmed points) or mean
        lats = [m["_lat"] for m in members]
        lngs = [m["_lng"] for m in members]
        centroid_lat = round(float(np.mean(lats)), 6)
        centroid_lng = round(float(np.mean(lngs)), 6)

        distances = [haversine_meters(centroid_lat, centroid_lng, m["_lat"], m["_lng"]) for m in members]
        radius_meters = round(max(75.0, max(distances) if distances else 75.0), 1)

        # Dominant department (tier2)
        dept_votes = [
            str(m.get("tier2") or m.get("assignedDepartment") or "").strip()
            for m in members
            if str(m.get("tier2") or m.get("assignedDepartment") or "").strip()
        ]
        if dept_votes:
            tier2 = Counter(dept_votes).most_common(1)[0][0]
        else:
            tier2 = DEFAULT_CATEGORY_DEPT.get(category_label, "Municipal Operations")

        # Nearest / dominant address label
        address_votes = [extract_address(m) for m in members if extract_address(m)]
        if address_votes:
            address_label = Counter(address_votes).most_common(1)[0][0]
        else:
            address_label = f"{centroid_lat:.4f}, {centroid_lng:.4f}"

        report_count = len(members)
        extra_confirmations = sum(int(m.get("multiCitizenConfirmations") or 0) for m in members)
        total_confirmations = report_count + extra_confirmations
        unresolved_count = sum(1 for m in members if str(m.get("status") or "") not in TERMINAL_STATUSES)
        breached_count = sum(
            1
            for m in members
            if bool((m.get("sla") or {}).get("isBreached")) and str(m.get("status") or "") not in TERMINAL_STATUSES
        )

        priority_vals = []
        for m in members:
            val = m.get("priorityScore")
            if isinstance(val, (int, float)) and math.isfinite(val):
                priority_vals.append(float(val))
            else:
                p_map = {"Critical": 85.0, "High": 65.0, "Medium": 45.0, "Low": 25.0}
                priority_vals.append(p_map.get(str(m.get("priority") or "Medium"), 50.0))

        avg_priority = round(float(np.mean(priority_vals)), 2) if priority_vals else 50.0
        risk_score, severity = compute_risk_score(
            report_count, extra_confirmations, avg_priority, unresolved_count, breached_count
        )

        report_ids = []
        for m in members:
            rid = m.get("_id") or m.get("id") or m.get("reportId")
            if rid is not None:
                report_ids.append(str(rid))

        clusters.append(
            {
                "clusterId": f"hs_{category_label.lower()}_{round(centroid_lat, 4)}_{round(centroid_lng, 4)}",
                "category": category_label,
                "tier2": tier2,
                "centroid": {"latitude": centroid_lat, "longitude": centroid_lng},
                "addressLabel": address_label,
                "radiusMeters": radius_meters,
                "reportCount": report_count,
                "totalConfirmations": total_confirmations,
                "unresolvedCount": unresolved_count,
                "breachedCount": breached_count,
                "avgPriorityScore": avg_priority,
                "riskScore": risk_score,
                "severity": severity,
                "reportIds": report_ids,
            }
        )

    return clusters


def detect_hotspots(payload):
    raw_reports = payload.get("reports") or []
    eps_meters = float(payload.get("epsMeters", 150.0))
    min_samples = int(payload.get("minSamples", 3))
    partition_by_category = payload.get("partitionByCategory", True)

    valid_records = []
    for rep in raw_reports:
        coords = extract_lat_lng(rep)
        if not coords:
            continue
        item = dict(rep)
        item["_lat"], item["_lng"] = coords
        valid_records.append(item)

    clusters = []
    if partition_by_category:
        by_cat = {}
        for rec in valid_records:
            cat = str(rec.get("category") or "GENERAL")
            by_cat.setdefault(cat, []).append(rec)
        for cat, cat_records in sorted(by_cat.items()):
            clusters.extend(run_dbscan_partition(cat_records, cat, eps_meters=eps_meters, min_samples=min_samples))
    else:
        clusters.extend(run_dbscan_partition(valid_records, "OVERALL", eps_meters=eps_meters, min_samples=min_samples))

    clusters.sort(key=lambda c: (-c["riskScore"], -c["reportCount"], c["clusterId"]))
    return {
        "epsMeters": eps_meters,
        "minSamples": min_samples,
        "totalInputReports": len(raw_reports),
        "validGeoReports": len(valid_records),
        "clusterCount": len(clusters),
        "clusters": clusters,
    }


def main():
    try:
        if len(sys.argv) > 1 and sys.argv[1].strip():
            raw_arg = sys.argv[1].strip()
            # Support reading from @filepath or raw JSON string
            if raw_arg.startswith("@"):
                with open(raw_arg[1:], "r", encoding="utf-8") as fh:
                    payload = json.load(fh)
            else:
                payload = json.loads(raw_arg)
        else:
            stdin_text = sys.stdin.read().strip()
            payload = json.loads(stdin_text) if stdin_text else {"reports": []}

        result = detect_hotspots(payload)
        print(json.dumps(result))
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
