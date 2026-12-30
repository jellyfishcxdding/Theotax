from __future__ import annotations

from typing import Any, Dict, Iterable, List, Mapping, Optional, Tuple

from engine.constants import (
    CAPACITY_BY_LEVEL,
    DEFAULT_HOME_CLUSTER_ID,
    GRID_SIZE,
    INITIAL_CITY_STATE,
    LEVEL_DOWN_HAPPINESS_MAX,
    LEVEL_UP_HAPPINESS_MIN,
    PROTECTED_ZONE_TYPES,
    PUBLIC_FACILITY_HAPPINESS_BOOST,
    PUBLIC_FACILITY_RADIUS,
    TOOL_COSTS,
    TOOL_TO_ZONE,
    BuildTool,
    ZoneType,
)
from engine.economy_engine import clamp


class BuildError(ValueError):
    """Raised when a build/zoning/relocation action violates map or budget rules."""


def tile_id(col: int, row: int) -> str:
    return f"tile_{col}_{row}"


def _in_bounds(col: int, row: int, grid_size: int = GRID_SIZE) -> bool:
    return 0 <= col < grid_size and 0 <= row < grid_size


def _manhattan(c1: int, r1: int, c2: int, r2: int) -> int:
    return abs(c1 - c2) + abs(r1 - r2)


_CLUSTER_NAME_POOLS: Dict[ZoneType, Tuple[str, ...]] = {
    ZoneType.RESIDENTIAL: (
        "Klaster Kosan Melati",
        "Klaster Kosan Cempaka",
        "Klaster Kosan Anggrek",
        "Klaster Kosan Kenanga",
        "Klaster Kosan Flamboyan",
        "Klaster Kosan Dahlia",
    ),
    ZoneType.COMMERCIAL: (
        "Sentra Warteg Kampus",
        "Deret Warung Kopi & Fotokopi",
        "Pasar Jajanan Sore",
        "Ruko Kuliner Mahasiswa",
        "Kantin & Laundry Express",
    ),
    ZoneType.PUBLIC: (
        "Taman Baca Mahasiswa",
        "Halte Shuttle Kampus",
        "Ruang Terbuka Hijau",
        "Pos Kesehatan Warga",
    ),
}


def _pick_cluster_name(ztype: ZoneType, existing: Iterable[Mapping[str, Any]], col: int, row: int) -> str:
    if ztype == ZoneType.ROAD:
        return f"Jalan ({col},{row})"
    if ztype == ZoneType.GOV:
        return "Balai Kota"
    if ztype == ZoneType.CAMPUS:
        return "Kampus Utama"
    pool = _CLUSTER_NAME_POOLS.get(ztype, ("Klaster Baru",))
    used = {str(c.get("name", "")) for c in existing if c.get("type") == ztype.value}
    for candidate in pool:
        if candidate not in used:
            return candidate
    count = sum(1 for c in existing if c.get("type") == ztype.value) + 1
    return f"{pool[0]} #{count}"


def make_cluster(
    col: int,
    row: int,
    ztype: ZoneType,
    *,
    name: str,
    level: int = 1,
    occupants: int = 0,
    monthly_cost_or_revenue: float = 0.0,
    tax_contribution: float = 0.0,
    happiness: float = 72.0,
    has_road_access: bool = True,
    status_badge: str = "STABIL",
    resident_quote: str = "",
) -> Dict[str, Any]:
    lvl = int(clamp(float(level), 1, 3))
    cap = CAPACITY_BY_LEVEL[ztype][lvl]
    return {
        "id": tile_id(col, row),
        "col": col,
        "row": row,
        "name": name,
        "type": ztype.value,
        "level": lvl,
        "occupants": min(int(occupants), cap) if cap > 0 else 0,
        "capacity": cap,
        "monthly_cost_or_revenue": round(float(monthly_cost_or_revenue), 1),
        "tax_contribution": round(float(tax_contribution), 2),
        "happiness": round(clamp(float(happiness), 0.0, 100.0), 1),
        "has_road_access": bool(has_road_access),
        "status_badge": status_badge,
        "resident_quote": resident_quote,
    }


def create_initial_world() -> Dict[str, Any]:
    """Create the Month-1 20x20 starting city layout defined in GDD Section 3:
    1 main arterial road + short cross-spur, Balai Kota, Kampus Utama,
    2 Lv.1 Kosan clusters (including Klaster Kosan Melati = civilian default home),
    and 2 Lv.1 UMKM/Warteg clusters. Total starting population = 68 (Gov Plan Section 4).
    """
    clusters: List[Dict[str, Any]] = []

    # Main arterial road along row 9 (cols 4..15) + short cross-road at col 9 (rows 7..11)
    road_coords = {(col, 9) for col in range(4, 16)} | {(9, row) for row in range(7, 12)}
    for col, row in sorted(road_coords):
        clusters.append(
            make_cluster(
                col,
                row,
                ZoneType.ROAD,
                name=f"Jalan Poros ({col},{row})",
                status_badge="JALAN AKTIF",
            )
        )

    # Landmarks sitting directly adjacent to the arterial road
    clusters.append(
        make_cluster(
            8,
            8,
            ZoneType.GOV,
            name="Balai Kota",
            happiness=75.0,
            status_badge="PUSAT KEBIJAKAN",
            resident_quote="Kas kota harus cukup sampai akhir tahun anggaran.",
        )
    )
    clusters.append(
        make_cluster(
            11,
            8,
            ZoneType.CAMPUS,
            name="Kampus Utama",
            happiness=72.0,
            status_badge="KULIAH AKTIF",
            resident_quote="Uang makan sama sewa kos makin dipantau anak-anak BEM.",
        )
    )

    base_kos = INITIAL_CITY_STATE["student_kos_cost"]
    prop_tax_pct = INITIAL_CITY_STATE["property_tax_rate"] / 100.0
    vat_pct = INITIAL_CITY_STATE["vat_rate"] / 100.0

    # 2 Kosan Lv.1 clusters (18 + 16 = 34 kos residents; + 34 campus/UMKM workers = 68 pop)
    # tile_6_8 == DEFAULT_HOME_CLUSTER_ID ("Klaster Kosan Melati")
    assert tile_id(6, 8) == DEFAULT_HOME_CLUSTER_ID
    clusters.append(
        make_cluster(
            6,
            8,
            ZoneType.RESIDENTIAL,
            name="Klaster Kosan Melati",
            level=1,
            occupants=18,
            monthly_cost_or_revenue=base_kos,
            tax_contribution=round((base_kos * 18 * prop_tax_pct) / 1000.0 * 40.0, 2),
            happiness=72.0,
            status_badge="STABIL",
            resident_quote="Masih Rp1,2 juta sebulan, asal pajak kos nggak naik lagi.",
        )
    )
    clusters.append(
        make_cluster(
            6,
            10,
            ZoneType.RESIDENTIAL,
            name="Klaster Kosan Cempaka",
            level=1,
            occupants=16,
            monthly_cost_or_revenue=base_kos - 50.0,
            tax_contribution=round(((base_kos - 50.0) * 16 * prop_tax_pct) / 1000.0 * 40.0, 2),
            happiness=73.0,
            status_badge="STABIL",
            resident_quote="Kamar agak sempit tapi dekat warteg, masih ketutup uang saku.",
        )
    )

    # 2 UMKM / Warteg Lv.1 clusters (occupants 17 + 17 -> total city occupants = 68)
    clusters.append(
        make_cluster(
            12,
            10,
            ZoneType.COMMERCIAL,
            name="Sentra Warteg Kampus",
            level=1,
            occupants=17,
            monthly_cost_or_revenue=8500.0,
            tax_contribution=round((8500.0 * vat_pct) / 10.0, 2),
            happiness=72.0,
            status_badge="RAMAI MAHASISWA",
            resident_quote="Paket nasi sayur telur masih Rp13 ribu kalau bahan pokok stabil.",
        )
    )
    clusters.append(
        make_cluster(
            10,
            11,
            ZoneType.COMMERCIAL,
            name="Deret Warung Kopi & Fotokopi",
            level=1,
            occupants=17,
            monthly_cost_or_revenue=7200.0,
            tax_contribution=round((7200.0 * vat_pct) / 10.0, 2),
            happiness=71.0,
            status_badge="STABIL",
            resident_quote="Anak kampus nongkrong tiap malam, tapi sensitif banget sama harga.",
        )
    )

    recompute_road_access(clusters)
    return {"grid_size": GRID_SIZE, "clusters": clusters}


def recompute_road_access(clusters: List[Dict[str, Any]]) -> None:
    """A non-road cluster has road access if any cardinal neighbor is a ROAD tile."""
    road_tiles = {
        (int(c["col"]), int(c["row"]))
        for c in clusters
        if c.get("type") == ZoneType.ROAD.value
    }
    for c in clusters:
        col, row = int(c["col"]), int(c["row"])
        if c.get("type") == ZoneType.ROAD.value:
            c["has_road_access"] = True
            continue
        neighbors = ((col - 1, row), (col + 1, row), (col, row - 1), (col, row + 1))
        c["has_road_access"] = any(nb in road_tiles for nb in neighbors)


def total_population(clusters: Iterable[Mapping[str, Any]]) -> int:
    return sum(int(c.get("occupants", 0)) for c in clusters)


def apply_build_action(
    world: Dict[str, Any],
    city_state: Dict[str, Any],
    tool: BuildTool,
    col: int,
    row: int,
    custom_name: Optional[str] = None,
) -> Tuple[Dict[str, Any], Dict[str, Any], Optional[Dict[str, Any]]]:
    """Execute one TheoTown-style build/zoning/bulldoze action on the 20x20 grid.

    Mutates copies and returns `(new_world, new_city_state, affected_cluster_or_none)`.
    Raises `BuildError` on out-of-bounds, occupied tile, protected landmark, or low treasury.
    """
    grid_size = int(world.get("grid_size", GRID_SIZE))
    if not _in_bounds(col, row, grid_size):
        raise BuildError(f"Koordinat ({col},{row}) di luar peta {grid_size}x{grid_size}.")

    clusters: List[Dict[str, Any]] = [dict(c) for c in world.get("clusters", [])]
    next_city = dict(city_state)
    existing_idx = next(
        (i for i, c in enumerate(clusters) if int(c["col"]) == col and int(c["row"]) == row),
        None,
    )

    if tool == BuildTool.INSPECT:
        found = clusters[existing_idx] if existing_idx is not None else None
        return {"grid_size": grid_size, "clusters": clusters}, next_city, found

    cost = TOOL_COSTS[tool]
    if float(next_city["treasury"]) < cost:
        raise BuildError(f"Kas Kota tidak cukup (butuh Rp{cost:.0f} jt).")

    if tool == BuildTool.BULLDOZE:
        if existing_idx is None:
            raise BuildError("Tile sudah kosong.")
        target = clusters[existing_idx]
        if ZoneType(target["type"]) in PROTECTED_ZONE_TYPES:
            raise BuildError(f"{target['name']} tidak boleh dirobohkan.")
        removed = clusters.pop(existing_idx)
        next_city["treasury"] = round(float(next_city["treasury"]) - cost, 1)
        recompute_road_access(clusters)
        return {"grid_size": grid_size, "clusters": clusters}, next_city, removed

    # Placement tools: ROAD, ZONE_R, ZONE_C, ZONE_P
    if existing_idx is not None:
        raise BuildError(f"Tile ({col},{row}) sudah terisi oleh {clusters[existing_idx]['name']}.")

    ztype = TOOL_TO_ZONE[tool]
    name = (custom_name or "").strip() or _pick_cluster_name(ztype, clusters, col, row)

    if ztype == ZoneType.RESIDENTIAL:
        occ = 12
        monthly = float(next_city["student_kos_cost"])
        tax_c = round((monthly * occ * (float(next_city["property_tax_rate"]) / 100.0)) / 1000.0 * 40.0, 2)
        quote = "Kos baru buka, kamar masih bersih."
        badge = "ZONA BARU"
    elif ztype == ZoneType.COMMERCIAL:
        occ = 10
        monthly = 6800.0
        tax_c = round((monthly * (float(next_city["vat_rate"]) / 100.0)) / 10.0, 2)
        quote = "Warung baru buka, semoga ramai anak kampus."
        badge = "BARU BUKA"
    elif ztype == ZoneType.PUBLIC:
        occ = 0
        monthly = 0.0
        tax_c = 0.0
        quote = "Enak ada fasilitas umum dekat kos."
        badge = "FASILITAS AKTIF"
    else:  # ROAD
        occ = 0
        monthly = 0.0
        tax_c = 0.0
        quote = ""
        badge = "JALAN AKTIF"

    placed = make_cluster(
        col,
        row,
        ztype,
        name=name,
        level=1,
        occupants=occ,
        monthly_cost_or_revenue=monthly,
        tax_contribution=tax_c,
        happiness=float(next_city["student_happiness"]),
        status_badge=badge,
        resident_quote=quote,
    )
    clusters.append(placed)
    recompute_road_access(clusters)

    # Zone P boosts happiness (+12) for clusters within Manhattan radius 3 (Gov Plan Section 2A)
    if ztype == ZoneType.PUBLIC:
        for c in clusters:
            if c["id"] == placed["id"] or c["type"] == ZoneType.ROAD.value:
                continue
            if _manhattan(col, row, int(c["col"]), int(c["row"])) <= PUBLIC_FACILITY_RADIUS:
                c["happiness"] = round(clamp(float(c["happiness"]) + PUBLIC_FACILITY_HAPPINESS_BOOST, 0.0, 100.0), 1)

    next_city["treasury"] = round(float(next_city["treasury"]) - cost, 1)
    # Re-fetch placed after recompute_road_access updated it
    placed_final = next(c for c in clusters if c["id"] == placed["id"])
    return {"grid_size": grid_size, "clusters": clusters}, next_city, placed_final


def relocate_civilian_home(
    world: Mapping[str, Any],
    civilian_state: Mapping[str, Any],
    target_cluster_id: str,
    move_fee: float,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Move the civilian player's `home_cluster_id` to another RESIDENTIAL cluster with spare
    capacity, charging `move_fee` (ribu Rp) from savings (Civilian Plan Section 2A)."""
    clusters: List[Dict[str, Any]] = [dict(c) for c in world.get("clusters", [])]
    civ = dict(civilian_state)

    current_id = str(civ["home_cluster_id"])
    if target_cluster_id == current_id:
        raise BuildError("Kamu sudah tinggal di klaster kos ini.")

    target = next((c for c in clusters if c["id"] == target_cluster_id), None)
    if target is None or target.get("type") != ZoneType.RESIDENTIAL.value:
        raise BuildError("Tujuan pindah harus berupa klaster kosan (RESIDENTIAL).")

    if int(target["occupants"]) >= int(target["capacity"]):
        raise BuildError(f"{target['name']} sudah penuh.")

    if float(civ["savings"]) < move_fee:
        raise BuildError(f"Tabungan tidak cukup untuk biaya pindahan Rp{move_fee:,.0f} ribu.")

    old_home = next((c for c in clusters if c["id"] == current_id), None)
    if old_home is not None and int(old_home["occupants"]) > 0:
        old_home["occupants"] = int(old_home["occupants"]) - 1
    target["occupants"] = int(target["occupants"]) + 1

    civ["home_cluster_id"] = target_cluster_id
    civ["savings"] = round(float(civ["savings"]) - move_fee, 1)
    return {"grid_size": int(world.get("grid_size", GRID_SIZE)), "clusters": clusters}, civ
