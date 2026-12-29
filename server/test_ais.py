import unittest
from unittest.mock import patch

from server.ais import LocalAISDecoder, parse_internet_message
from server import app


class AisDecoderTests(unittest.TestCase):
    def test_decodes_local_vhf_position_report(self) -> None:
        decoder = LocalAISDecoder()
        update = decoder.decode_line("!AIVDO,1,1,,A,15M67FOP1sG?ur@E`FL8T@01P000,0*2A")
        self.assertIsNotNone(update)
        assert update is not None
        self.assertEqual(update["mmsi"], "366053209")
        self.assertAlmostEqual(update["latitude"], 37.802)
        self.assertAlmostEqual(update["longitude"], -122.341)
        self.assertAlmostEqual(update["sog"], 12.3)
        self.assertAlmostEqual(update["cog"], 219.3)
        self.assertEqual(update["source"], "local")

    def test_ignores_non_ais_and_invalid_nmea(self) -> None:
        decoder = LocalAISDecoder()
        self.assertIsNone(decoder.decode_line("$GPRMC,123519,A,,,,,,,"))
        self.assertIsNone(decoder.decode_line("!AIVDM,1,1,,A,invalid,0*00"))

    def test_normalizes_openwaters_position_report(self) -> None:
        update = parse_internet_message({
            "type": "event",
            "time": "2026-12-29T12:00:00Z",
            "source": "kystverket",
            "license": "NLOD-2.0",
            "attribution": "Open Waters AIS (https://openwaters.io/ais/).",
            "mmsi": 123456789,
            "msg_type": "PositionReport",
            "lat": 48.1,
            "lon": -4.5,
            "message": {
                "UserID": 123456789,
                "ShipName": "TEST VESSEL",
                "Sog": 8.4,
                "Cog": 270.5,
                "TrueHeading": 271,
                "NavigationalStatus": 0,
                "Valid": True,
            },
        })
        self.assertIsNotNone(update)
        assert update is not None
        self.assertEqual(update["mmsi"], "123456789")
        self.assertEqual(update["name"], "TEST VESSEL")
        self.assertEqual(update["latitude"], 48.1)
        self.assertEqual(update["longitude"], -4.5)
        self.assertEqual(update["sog"], 8.4)
        self.assertEqual(update["source"], "internet")
        self.assertEqual(update["upstreamSource"], "kystverket")
        self.assertEqual(update["license"], "NLOD-2.0")
        self.assertEqual(update["attribution"], "Open Waters AIS (https://openwaters.io/ais/).")
        self.assertEqual(update["positionAt"], update["updatedAt"])

    def test_openwaters_static_report_keeps_position_timestamp(self) -> None:
        update = parse_internet_message({
            "type": "event",
            "time": "2026-12-29T12:05:00Z",
            "position_at": "2026-12-29T11:55:00Z",
            "mmsi": 123456789,
            "msg_type": "ShipStaticData",
            "lat": 48.1,
            "lon": -4.5,
            "message": {"UserID": 123456789, "ShipName": "TEST VESSEL", "Valid": True},
        })
        self.assertIsNotNone(update)
        assert update is not None
        self.assertEqual(update["name"], "TEST VESSEL")
        self.assertLess(update["positionAt"], update["updatedAt"])

    def test_openwaters_class_b_static_report_reads_nested_name(self) -> None:
        update = parse_internet_message({
            "type": "event",
            "mmsi": 123456789,
            "msg_type": "StaticDataReport",
            "message": {
                "UserID": 123456789,
                "Valid": True,
                "ReportA": {"Name": "CLASS B VESSEL"},
            },
        })
        self.assertIsNotNone(update)
        assert update is not None
        self.assertEqual(update["name"], "CLASS B VESSEL")

    def test_keeps_aishub_and_aisstream_with_attribution(self) -> None:
        for source in ("aishub", "aisstream"):
            update = parse_internet_message({
                "type": "event",
                "source": source,
                "license": "CC0-1.0",
                "attribution": f"Open Waters AIS · {source}",
                "msg_type": "PositionReport",
                "mmsi": 123456789,
                "lat": 48.1,
                "lon": -4.5,
                "message": {"UserID": 123456789, "Valid": True},
            })
            self.assertIsNotNone(update)
            assert update is not None
            self.assertEqual(update["upstreamSource"], source)
            self.assertEqual(update["license"], "CC0-1.0")
            self.assertEqual(update["attribution"], f"Open Waters AIS · {source}")

    def test_rejects_non_event_and_position_without_coordinates(self) -> None:
        self.assertIsNone(parse_internet_message({"type": "welcome"}))
        self.assertIsNone(parse_internet_message({
            "type": "event",
            "msg_type": "PositionReport",
            "mmsi": 123456789,
            "message": {"UserID": 123456789, "Valid": True},
        }))
        self.assertIsNone(parse_internet_message({"type": "event", "msg_type": "Unknown"}))

    def test_rejects_invalid_position_report(self) -> None:
        self.assertIsNone(parse_internet_message({
            "type": "event",
            "msg_type": "PositionReport",
            "mmsi": 123456789,
            "lat": 48.1,
            "lon": -4.5,
            "message": {"UserID": 123456789, "Valid": False},
        }))

    def test_target_state_keeps_static_and_dynamic_data_together(self) -> None:
        isolated_targets = {"local": {}, "internet": {}}
        with patch.object(app, "ais_targets", isolated_targets):
            app._upsert_ais_target({
                "mmsi": "123456789",
                "latitude": 48.1,
                "longitude": -4.5,
                "sog": 7.2,
                "source": "local",
                "updatedAt": 1000,
            })
            app._upsert_ais_target({
                "mmsi": "123456789",
                "name": "TEST VESSEL",
                "source": "local",
                "updatedAt": 2000,
            })
        target = isolated_targets["local"]["123456789"]
        self.assertEqual(target["name"], "TEST VESSEL")
        self.assertEqual(target["latitude"], 48.1)
        self.assertEqual(target["longitude"], -4.5)
        self.assertEqual(target["sog"], 7.2)
        self.assertIsNone(target["heading"])

    def test_older_snapshot_does_not_replace_newer_position(self) -> None:
        isolated_targets = {"local": {}, "internet": {}}
        with patch.object(app, "ais_targets", isolated_targets):
            app._upsert_ais_target({
                "mmsi": "123456789",
                "latitude": 48.1,
                "longitude": -4.5,
                "sog": 7.2,
                "source": "internet",
                "updatedAt": 2000,
                "positionAt": 2000,
            })
            app._upsert_ais_target({
                "mmsi": "123456789",
                "name": "OLD SNAPSHOT",
                "latitude": 40.0,
                "longitude": -5.0,
                "sog": 2.0,
                "source": "internet",
                "updatedAt": 1000,
                "positionAt": 1000,
            })
        target = isolated_targets["internet"]["123456789"]
        self.assertEqual(target["name"], "OLD SNAPSHOT")
        self.assertEqual(target["latitude"], 48.1)
        self.assertEqual(target["longitude"], -4.5)
        self.assertEqual(target["sog"], 7.2)
        self.assertEqual(target["positionAt"], 2000)
        self.assertEqual(target["updatedAt"], 2000)

    def test_internet_subscription_tracks_a_limited_area_around_vessel(self) -> None:
        subscription = app._openwaters_subscription({"latitude": 43.6, "longitude": 1.4})
        self.assertEqual(subscription["type"], "subscribe")
        self.assertTrue(subscription["snapshot"])
        min_lat, min_lon, max_lat, max_lon = subscription["bbox"][0]
        self.assertAlmostEqual(min_lat, 43.35)
        self.assertAlmostEqual(max_lat, 43.85)
        self.assertAlmostEqual((min_lon + max_lon) / 2, 1.4)

    def test_internet_subscription_wraps_at_dateline_and_poles(self) -> None:
        dateline = app._openwaters_subscription({"latitude": 0, "longitude": 179.9})
        polar = app._openwaters_subscription({"latitude": 89.9, "longitude": 0})
        self.assertEqual(len(dateline["bbox"]), 2)
        self.assertEqual(dateline["bbox"][0][3], 180)
        self.assertEqual(dateline["bbox"][1][1], -180)
        self.assertEqual(polar["bbox"][0][2], 90)

    def test_local_source_falls_back_to_internet_without_api_key(self) -> None:
        isolated_targets = {
            "local": {},
            "internet": {"123456789": {"mmsi": "123456789", "updatedAt": 100}},
        }
        with (
            patch.object(app, "ais_targets", isolated_targets),
            patch.object(app, "ais_source", "local"),
            patch.object(app, "OPENWATERS_API_KEY", ""),
            patch.object(app.time, "time", return_value=0.2),
        ):
            snapshot = app.combine_fields()
        ais = snapshot["ais"]
        self.assertEqual(ais["source"], "internet")
        self.assertEqual(ais["requestedSource"], "local")
        self.assertEqual(len(ais["targets"]), 1)
        self.assertEqual(ais["localTargetCount"], 0)
        self.assertEqual(ais["internetTargetCount"], 1)
        self.assertTrue(ais["internetConfigured"])

    def test_local_targets_take_priority_over_internet_fallback(self) -> None:
        isolated_targets = {
            "local": {"111111111": {"mmsi": "111111111", "updatedAt": 150}},
            "internet": {"123456789": {"mmsi": "123456789", "updatedAt": 100}},
        }
        with (
            patch.object(app, "ais_targets", isolated_targets),
            patch.object(app, "ais_source", "local"),
            patch.object(app.time, "time", return_value=0.2),
        ):
            snapshot = app.combine_fields()
        ais = snapshot["ais"]
        self.assertEqual(ais["source"], "local")
        self.assertEqual(ais["requestedSource"], "local")
        self.assertEqual(len(ais["targets"]), 1)
        self.assertEqual(ais["targets"][0]["mmsi"], "111111111")

    def test_internet_ais_wanted_covers_fallback_anonymously(self) -> None:
        with patch.object(app, "OPENWATERS_API_KEY", ""):
            self.assertTrue(app._internet_ais_wanted("internet", True, 5))
            self.assertFalse(app._internet_ais_wanted("internet", False, 0))
            self.assertTrue(app._internet_ais_wanted("local", True, 0))
            self.assertFalse(app._internet_ais_wanted("local", True, 3))

    def test_stale_position_timestamp_hides_target_despite_recent_static_update(self) -> None:
        isolated_targets = {
            "local": {},
            "internet": {
                "123456789": {
                    "mmsi": "123456789",
                    "latitude": 48.1,
                    "longitude": -4.5,
                    "updatedAt": 1_000_000,
                    "positionAt": 0,
                }
            },
        }
        with (
            patch.object(app, "ais_targets", isolated_targets),
            patch.object(app, "ais_source", "internet"),
            patch.object(app.time, "time", return_value=1000),
        ):
            snapshot = app.combine_fields()
        self.assertEqual(snapshot["ais"]["targets"], [])
        self.assertEqual(snapshot["ais"]["internetTargetCount"], 0)

    def test_replay_position_takes_priority_for_openwaters_bounds(self) -> None:
        replay_position = {
            "position": {"latitude": 48.1, "longitude": -4.5},
            "receivedAt": 100_000,
        }
        navigation = {"position": {"latitude": 43.6, "longitude": 1.4}}
        with (
            patch.object(app, "ais_replay_position", replay_position),
            patch.object(app, "combine_fields", return_value={"navigation": navigation}),
            patch.object(app.time, "time", return_value=100),
        ):
            self.assertEqual(app._current_ais_position(), replay_position["position"])

    def test_stale_replay_position_falls_back_to_live_navigation(self) -> None:
        replay_position = {
            "position": {"latitude": 48.1, "longitude": -4.5},
            "receivedAt": 0,
        }
        navigation = {"position": {"latitude": 43.6, "longitude": 1.4}}
        with (
            patch.object(app, "ais_replay_position", replay_position),
            patch.object(app, "combine_fields", return_value={"navigation": navigation}),
            patch.object(app.time, "time", return_value=100),
        ):
            self.assertEqual(app._current_ais_position(), navigation["position"])

    def test_replay_position_validation_accepts_null_or_valid_coordinates(self) -> None:
        self.assertTrue(app._valid_ais_replay_position_update({"position": None}))
        self.assertTrue(app._valid_ais_replay_position_update({
            "position": {"latitude": 48.1, "longitude": -4.5}
        }))
        self.assertFalse(app._valid_ais_replay_position_update({
            "position": {"latitude": 91, "longitude": -4.5}
        }))
        self.assertFalse(app._valid_ais_replay_position_update({"position": "48.1,-4.5"}))


if __name__ == "__main__":
    unittest.main()
