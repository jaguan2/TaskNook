import json

import pytest

from app import create_app
from models import User, db
from routes.room_designs import DESIGN_LIMIT, DESIGN_NAME_MAX


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("TASKNOOK_DB", str(tmp_path / "designs.db"))
    return create_app().test_client()


def register(client, name="designer"):
    data = client.post("/api/auth/register", json={"username": name, "password": "test1234"}).get_json()
    return {"Authorization": f"Bearer {data['token']}"}


def snapshot():
    return {"version": 1, "mode": "iso", "layout": {"placements": [], "iso": {
        "version": 2, "w": 8, "d": 8, "lighting": "golden", "placements": [
            {"id": "shelf", "item": "bookshelf", "gx": 1, "gy": 1, "rot": 1,
             "dimensions": {"w": 3, "d": 1}, "decor": {"layout": "plants"}, "tint": "#7799aa"},
        ]}}}


def test_design_lifecycle_is_independent_of_current_room(client):
    auth = register(client)
    room = {"placements": [{"id": "plant", "item": "monstera", "x": 80, "y": 400}]}
    assert client.put("/api/room", json=room, headers=auth).status_code == 200
    assert client.get("/api/room/designs", headers=auth).get_json()["designs"] == []
    res = client.post("/api/room/designs", json={"name": "  Reading nook  ", "snapshot": snapshot()}, headers=auth)
    assert res.status_code == 201
    design = res.get_json()["designs"][0]
    assert design["name"] == "Reading nook"
    assert design["snapshot"] == snapshot()
    key = design["id"]
    assert client.patch(f"/api/room/designs/{key}", json={"name": "Winter reading"}, headers=auth).status_code == 200
    changed = snapshot()
    changed["layout"]["iso"]["placements"] = []
    assert client.patch(f"/api/room/designs/{key}", json={"snapshot": changed}, headers=auth).status_code == 200
    listed = client.get("/api/room/designs", headers=auth).get_json()["designs"]
    assert [(d["id"], d["name"], d["snapshot"]) for d in listed] == [(key, "Winter reading", changed)]
    assert client.get("/api/room", headers=auth).get_json()["placements"] == room["placements"]
    assert client.delete(f"/api/room/designs/{key}", headers=auth).status_code == 200
    assert client.get("/api/room/designs", headers=auth).get_json()["designs"] == []


def test_duplicate_names_and_limit_preserve_existing_designs(client):
    auth = register(client)
    first = client.post("/api/room/designs", json={"name": "Cozy", "snapshot": snapshot()}, headers=auth).get_json()
    assert client.post("/api/room/designs", json={"name": "COZY", "snapshot": snapshot()}, headers=auth).status_code == 409
    for i in range(1, DESIGN_LIMIT):
        assert client.post("/api/room/designs", json={"name": f"Room {i}", "snapshot": snapshot()}, headers=auth).status_code == 201
    assert client.post("/api/room/designs", json={"name": "One too many", "snapshot": snapshot()}, headers=auth).status_code == 409
    key = first["designs"][0]["id"]
    assert client.patch(f"/api/room/designs/{key}", json={"name": "Room 1"}, headers=auth).status_code == 409
    assert client.patch(f"/api/room/designs/{key}", json={"snapshot": snapshot()}, headers=auth).status_code == 200
    assert len(client.get("/api/room/designs", headers=auth).get_json()["designs"]) == DESIGN_LIMIT


@pytest.mark.parametrize("data", [None, [], {}, {"name": ""}, {"name": 12},
    {"name": "x" * (DESIGN_NAME_MAX + 1), "snapshot": {}},
    {"name": "Bad", "snapshot": {"version": True, "mode": "iso", "layout": {}}},
    {"name": "Bad", "snapshot": {"version": 1.0, "mode": "iso", "layout": {}}},
    {"name": "Bad", "snapshot": {"version": 1, "mode": "iso", "layout": {"placements": []}}},
])
def test_invalid_requests_cannot_overwrite_library(client, data):
    auth = register(client)
    before = client.post("/api/room/designs", json={"name": "Safe", "snapshot": snapshot()}, headers=auth).get_json()
    assert client.post("/api/room/designs", json=data, headers=auth).status_code == 400
    assert client.get("/api/room/designs", headers=auth).get_json() == before
    key = before["designs"][0]["id"]
    assert client.patch(f"/api/room/designs/{key}", json={"name": "Changed", "snapshot": {}}, headers=auth).status_code == 400
    assert client.get("/api/room/designs", headers=auth).get_json() == before


def test_designs_are_user_scoped_and_authenticated(client):
    first, second = register(client), register(client, "another-designer")
    key = client.post("/api/room/designs", json={"name": "Private", "snapshot": snapshot()}, headers=first).get_json()["designs"][0]["id"]
    assert client.get("/api/room/designs", headers=second).get_json()["designs"] == []
    for method in (client.patch, client.delete):
        assert method(f"/api/room/designs/{key}", headers=second).status_code == 404
    assert client.get("/api/room/designs").status_code == 401


def test_classic_design_and_corrupt_storage_are_handled_without_data_loss(client):
    auth = register(client)
    classic = {"version": 1, "mode": "classic", "cottageView": "coast", "layout": {"placements": []}}
    res = client.post("/api/room/designs", json={"name": "Seaside", "snapshot": classic}, headers=auth)
    assert res.status_code == 201
    assert res.get_json()["designs"][0]["snapshot"]["cottageView"] == "coast"
    with client.application.app_context():
        user = User.query.filter_by(username="designer").one()
        user.room_designs = '[{"broken":true}]'
        db.session.commit()
    assert client.get("/api/room/designs", headers=auth).status_code == 503
    assert client.post("/api/room/designs", json={"name": "Keep safe", "snapshot": snapshot()}, headers=auth).status_code == 503
    with client.application.app_context():
        assert json.loads(User.query.filter_by(username="designer").one().room_designs) == [{"broken": True}]
