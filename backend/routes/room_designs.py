"""Reusable room snapshots, separate from the currently applied room."""
import json
from datetime import datetime, timezone
from uuid import uuid4

from flask import Blueprint, jsonify

from models import db
from request_validation import json_body
from .room_profile import clean_room_payload

DESIGN_LIMIT = 20
DESIGN_NAME_MAX = 40
COTTAGE_VIEWS = ("city", "woodland", "coast")


def clean_snapshot(raw):
    if not isinstance(raw, dict) or type(raw.get("version")) is not int or raw.get("version") != 1:
        return None
    mode = raw.get("mode")
    if mode not in ("iso", "classic") or not isinstance(raw.get("layout"), dict):
        return None
    layout = clean_room_payload(raw["layout"])
    if layout is None or (mode == "iso" and layout["iso"] is None):
        return None
    snapshot = {"version": 1, "mode": mode, "layout": layout}
    if mode == "classic":
        if raw.get("cottageView") not in COTTAGE_VIEWS:
            return None
        snapshot["cottageView"] = raw["cottageView"]
        layout["iso"] = None
    else:
        layout["placements"] = []
    return snapshot


class DesignStorageError(ValueError):
    """Refuse writes when the existing library cannot be read safely."""


def read_designs(user):
    try:
        value = json.loads(user.room_designs or "[]")
        if not isinstance(value, list) or len(value) > DESIGN_LIMIT:
            raise ValueError("Invalid library envelope")
        ids, names = set(), set()
        for design in value:
            if not isinstance(design, dict):
                raise ValueError("Invalid design record")
            key, name = design.get("id"), clean_name(design.get("name"))
            if not isinstance(key, str) or not key or key in ids or not name or name.casefold() in names:
                raise ValueError("Invalid design identity")
            if clean_snapshot(design.get("snapshot")) is None:
                raise ValueError("Invalid design snapshot")
            if not isinstance(design.get("updatedAt"), str):
                raise ValueError("Invalid design timestamp")
            datetime.fromisoformat(design["updatedAt"])
            ids.add(key)
            names.add(name.casefold())
        return value
    except (ValueError, TypeError) as exc:
        raise DesignStorageError("Saved designs could not be read; your library has not been changed") from exc


def clean_name(value):
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value if 0 < len(value) <= DESIGN_NAME_MAX else None


def create_room_designs_blueprint(require_auth):
    blueprint = Blueprint("room_designs", __name__)

    def response(designs, status=200):
        return jsonify({"designs": designs, "limit": DESIGN_LIMIT, "nameLimit": DESIGN_NAME_MAX}), status

    @blueprint.errorhandler(DesignStorageError)
    def unreadable_library(error):
        return jsonify({"error": str(error)}), 503

    def store(user, designs, status=200):
        user.room_designs = json.dumps(designs)
        db.session.commit()
        return response(designs, status)

    @blueprint.get("/api/room/designs")
    @require_auth
    def list_designs(user):
        return response(read_designs(user))

    @blueprint.post("/api/room/designs")
    @require_auth
    def create_design(user):
        data = json_body()
        name, snapshot = clean_name(data.get("name")), clean_snapshot(data.get("snapshot"))
        if not name or snapshot is None:
            return jsonify({"error": "Give this design a valid name and room layout"}), 400
        designs = read_designs(user)
        if any(d["name"].casefold() == name.casefold() for d in designs):
            return jsonify({"error": "A design with that name already exists"}), 409
        if len(designs) >= DESIGN_LIMIT:
            return jsonify({"error": f"You can save up to {DESIGN_LIMIT} designs; remove one first"}), 409
        designs.append({"id": uuid4().hex, "name": name, "snapshot": snapshot,
                        "updatedAt": datetime.now(timezone.utc).isoformat()})
        return store(user, designs, 201)

    @blueprint.patch("/api/room/designs/<design_id>")
    @require_auth
    def update_design(user, design_id):
        designs = read_designs(user)
        design = next((d for d in designs if d["id"] == design_id), None)
        if design is None:
            return jsonify({"error": "That saved design no longer exists"}), 404
        data = json_body()
        if not data or set(data) - {"name", "snapshot"}:
            return jsonify({"error": "Provide a name or a room snapshot"}), 400
        if "name" in data:
            name = clean_name(data["name"])
            if not name:
                return jsonify({"error": f"Design names must contain 1–{DESIGN_NAME_MAX} characters"}), 400
            if any(d["id"] != design_id and d["name"].casefold() == name.casefold() for d in designs):
                return jsonify({"error": "A design with that name already exists"}), 409
            design["name"] = name
        if "snapshot" in data:
            snapshot = clean_snapshot(data["snapshot"])
            if snapshot is None:
                return jsonify({"error": "Invalid design layout"}), 400
            design["snapshot"] = snapshot
        design["updatedAt"] = datetime.now(timezone.utc).isoformat()
        return store(user, designs)

    @blueprint.delete("/api/room/designs/<design_id>")
    @require_auth
    def delete_design(user, design_id):
        designs = read_designs(user)
        remaining = [d for d in designs if d["id"] != design_id]
        if len(remaining) == len(designs):
            return jsonify({"error": "That saved design no longer exists"}), 404
        return store(user, remaining)

    return blueprint
