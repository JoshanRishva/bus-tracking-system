import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import { io } from "socket.io-client";
import {
  Bookmark,
  BusFront,
  Clock3,
  Compass,
  Gauge,
  MapPin,
  Star,
} from "lucide-react";
import L from "leaflet";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:3000";

const busIcon = new L.DivIcon({
  html: `
    <div style="
      width:34px;
      height:34px;
      border-radius:9999px;
      background:#fff7ed;
      border:2px solid #f97316;
      display:flex;
      align-items:center;
      justify-content:center;
      font-size:18px;
      box-shadow:0 2px 8px rgba(0,0,0,0.18);
    ">🚌</div>
  `,
  className: "",
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

function MapControls({ lat, lng }) {
  const map = useMap();

  function handleRecenter() {
    if (lat == null || lng == null) return;
    map.flyTo([lat, lng], map.getZoom(), { duration: 1 });
  }

  return (
    <div className="leaflet-top leaflet-right !top-3 !right-3 z-[1000]">
      <div className="leaflet-control leaflet-bar !border-0 !bg-transparent !shadow-none">
        <button
          type="button"
          onClick={handleRecenter}
          className="flex h-12 w-12 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-lg transition hover:bg-orange-50 hover:text-orange-600"
          title="Recenter map"
        >
          <Compass size={18} />
        </button>
      </div>
    </div>
  );
}

function formatETA(eta) {
  if (eta == null || Number.isNaN(Number(eta))) return "--";
  const seconds = Number(eta);
  if (seconds <= 0) return "--";
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (secs === 0) return `${mins} min`;
  return `${mins} min ${secs} sec`;
}

function formatSpeed(speed) {
  if (speed == null || Number.isNaN(Number(speed))) return "--";
  const kmh = Number(speed);
  if (kmh < 1) return "--";
  return `${kmh.toFixed(1)} km/h`;
}

function getLiveLocationText(data) {
  if (!data) return "Waiting for location...";
  if (data.halted) return data.currentStop || "At stop";
  if (data.currentStop && data.nextStop) {
    return `Between ${data.currentStop} and ${data.nextStop}`;
  }
  return data.currentStop || "On route";
}

function formatLastUpdated(timestamp) {
  if (!timestamp) return "--";
  const diff = Math.floor((Date.now() - timestamp) / 1000);
  if (diff < 5) return "Just now";
  if (diff < 60) return `${diff}s ago`;
  const mins = Math.floor(diff / 60);
  return `${mins}m ago`;
}

export default function Monitor() {
  const { busId } = useParams();

  // ── All state declarations first ─────────────────────────────────────────
  const [user, setUser]                     = useState(null);
  const [bus, setBus]                       = useState(null);
  const [locationName, setLocationName]     = useState("Waiting for location...");
  const [bookmarked, setBookmarked]         = useState(false);
  const [rating, setRating]                 = useState(0);
  const [feedback, setFeedback]             = useState("");
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [lastUpdated, setLastUpdated]       = useState(null);

  const [previousRatings] = useState([
    { rating: 4, comment: "Bus was on time" },
    { rating: 5, comment: "Very smooth ride" },
    { rating: 3, comment: "Slight delay" },
  ]);

  const avgRating = useMemo(() => {
    if (!previousRatings.length) return 0;
    const total = previousRatings.reduce((sum, item) => sum + item.rating, 0);
    return total / previousRatings.length;
  }, [previousRatings]);

  // ── Fetch current user ────────────────────────────────────────────────────
  useEffect(() => {
    async function fetchUser() {
      try {
        const res = await fetch(`${API_BASE}/api/auth/me`, {
          credentials: "include",
        });
        const data = await res.json();
        setUser(data.user || null);
      } catch (err) {
        console.error("Failed to fetch user:", err);
      }
    }
    fetchUser();
  }, []);

  // ── Fetch bookmarks after user loads ──────────────────────────────────────
  useEffect(() => {
    if (!user) return;

    async function fetchBookmarks() {
      try {
        const res = await fetch(
          `${API_BASE}/api/buses/bookmarks/${user.id}`
        );
        const json = await res.json();
        const bookmarksArray = Array.isArray(json) ? json : json.bookmarks || [];
        const isBookmarked = bookmarksArray.some(
          (b) => String(b.bus_id) === String(busId)
        );
        setBookmarked(isBookmarked);
      } catch (err) {
        console.error("Failed to fetch bookmarks", err);
      }
    }

    fetchBookmarks();
  }, [user, busId]);

  // ── Socket connection ─────────────────────────────────────────────────────
  useEffect(() => {
    const selectedCity = JSON.parse(
      localStorage.getItem("selectedCity") || "null"
    );

    const socket = io(API_BASE, { withCredentials: true });

    function onConnect() {
      console.log("monitor socket connected:", socket.id);
      setConnectionStatus("live");
      if (selectedCity?.id) {
        socket.emit("joinCity", Number(selectedCity.id));
      }
    }

    function onDisconnect(reason) {
      console.log("monitor socket disconnected:", reason);
      setConnectionStatus("disconnected");
    }

    function handleBusUpdate(data) {
      console.log("monitor bus:update payload", data);
      if (String(data.id) !== String(busId)) return;
      setBus(data);
      setLocationName(getLiveLocationText(data));
      setLastUpdated(Date.now());
      setConnectionStatus("live");
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", (err) => {
      console.error("monitor socket connect error:", err.message);
    });
    socket.on("bus:update", handleBusUpdate);

    if (socket.connected) onConnect();

    return () => {
      if (selectedCity?.id) socket.emit("leaveCity", selectedCity.id);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("bus:update", handleBusUpdate);
      socket.disconnect();
    };
  }, [busId]);

  // ── Stale connection check ────────────────────────────────────────────────
  useEffect(() => {
    if (!lastUpdated) return;
    const interval = setInterval(() => {
      const diff = Date.now() - lastUpdated;
      if (diff > 15000) {
        setConnectionStatus((prev) =>
          prev === "disconnected" ? prev : "stale"
        );
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [lastUpdated]);

  // ── Toggle bookmark ───────────────────────────────────────────────────────
  async function toggleBookmark() {
    if (!user || !bus) return;
    try {
      setBookmarked((prev) => !prev);
      const res = await fetch(`${API_BASE}/api/buses/bookmark/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: user.id, bus_id: bus.id }),
      });
      const data = await res.json();
      if (!data.success) throw new Error("Toggle failed");
      console.log("Bookmark:", data.action);
    } catch (err) {
      console.error(err);
      setBookmarked((prev) => !prev);
    }
  }

  // ── Submit feedback ───────────────────────────────────────────────────────
  function submitFeedback() {
    console.log("feedback submit:", { busId, rating, feedback });
    alert("Feedback captured locally for now.");
    setRating(0);
    setFeedback("");
  }

  // ── Status badge helpers ──────────────────────────────────────────────────
  function getStatusBadgeClass() {
    if (connectionStatus === "connecting")  return "bg-gray-100 text-gray-600";
    if (connectionStatus === "disconnected") return "bg-red-50 text-red-600";
    if (connectionStatus === "stale")       return "bg-yellow-50 text-yellow-700";
    if (bus?.halted)                        return "bg-orange-50 text-orange-600";
    return "bg-green-50 text-green-600";
  }

  function getStatusBadgeText() {
    if (connectionStatus === "connecting")  return "Connecting...";
    if (connectionStatus === "disconnected") return "Disconnected";
    if (connectionStatus === "stale")       return "Updates delayed";
    if (bus?.halted)                        return "Bus halted";
    return "Bus moving";
  }

  // ── Waiting screen ────────────────────────────────────────────────────────
  if (!bus) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-100 px-4">
        <div className="w-full max-w-sm rounded-2xl border bg-white px-6 py-8 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
            <BusFront size={22} />
          </div>
          <div className="text-base font-semibold text-gray-800">
            Waiting for live bus feed
          </div>
          <div className="mt-1 text-sm text-gray-500">
            Loading bus data for monitor page...
          </div>
        </div>
      </div>
    );
  }

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <div className="h-screen bg-gray-100">

      {/* ── MOBILE LAYOUT ── */}
      <div className="flex h-full flex-col lg:hidden">
        <div className="z-[1000] border-b bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-orange-500 p-2 text-white">
              <BusFront size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-lg font-bold text-gray-800">
                Bus #{bus.id}
              </div>
              <div className="text-sm text-gray-500">
                Route {bus.route_id} monitoring
              </div>
            </div>
            <div className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusBadgeClass()}`}>
              {getStatusBadgeText()}
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 p-3 pb-0">
          <div className="h-full overflow-hidden rounded-2xl border bg-white shadow-sm">
            <div className="border-b bg-gray-50 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-gray-800">Live map view</div>
                  <div className="text-xs text-gray-500">Bus position updates in real time</div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium text-gray-700">{getStatusBadgeText()}</div>
                  <div className="text-[11px] text-gray-500">Updated {formatLastUpdated(lastUpdated)}</div>
                </div>
              </div>
            </div>

            <div className="h-[calc(100%-57px)]">
              <MapContainer
                center={[bus.lat, bus.lng]}
                zoom={14}
                style={{ height: "100%", width: "100%" }}
              >
                <TileLayer
                  attribution="&copy; OpenStreetMap"
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={[bus.lat, bus.lng]} icon={busIcon} />
                <MapControls lat={bus.lat} lng={bus.lng} />
              </MapContainer>
            </div>
          </div>
        </div>

        <div className="max-h-[42vh] rounded-t-3xl border-t bg-white px-4 pb-4 pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)]">
          <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-gray-300" />

          <div className="max-h-[calc(42vh-24px)] space-y-4 overflow-y-auto">
            <section className="rounded-2xl border bg-orange-50/70 p-4">
              <div className="mb-3 text-sm font-semibold text-gray-800">Live details</div>

              <div className="mb-3 flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-white p-2 text-orange-500 shadow-sm">
                  <MapPin size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-gray-500">Current location</div>
                  <div className="text-sm font-medium text-gray-800">{locationName}</div>
                </div>
              </div>

              <div className="mb-3 rounded-xl border border-white/70 bg-white/80 px-3 py-2">
                <div className="text-xs text-gray-500">Live update status</div>
                <div className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusBadgeClass()}`}>
                  {getStatusBadgeText()}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white p-3 shadow-sm">
                  <div className="text-xs text-gray-500">Next stop</div>
                  <div className="mt-1 text-sm font-semibold text-gray-800">
                    {bus.nextStop || "--"}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-sm">
                  <div className="text-xs text-gray-500">Status</div>
                  <div className={`mt-1 text-sm font-semibold ${bus.halted ? "text-orange-600" : "text-green-600"}`}>
                    {bus.halted ? "HALTED" : "MOVING"}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-sm">
                  <div className="flex items-center gap-1 text-xs text-gray-500">
                    <Clock3 size={13} /> ETA
                  </div>
                  <div className="mt-1 text-sm font-semibold text-gray-800">
                    {formatETA(bus.eta)}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-sm">
                  <div className="flex items-center gap-1 text-xs text-gray-500">
                    <Gauge size={13} /> Speed
                  </div>
                  <div className="mt-1 text-sm font-semibold text-gray-800">
                    {formatSpeed(bus.speed)}
                  </div>
                </div>
              </div>

              <div className="mt-3 text-xs text-gray-500">
                Last updated: {formatLastUpdated(lastUpdated)}
              </div>
            </section>

            <section className="rounded-2xl border bg-white p-4">
              <button
                onClick={toggleBookmark}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                  bookmarked
                    ? "border-yellow-300 bg-yellow-50 text-yellow-700"
                    : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
                }`}
              >
                <Bookmark size={18} />
                {bookmarked ? "Bookmarked" : "Bookmark Bus"}
              </button>
            </section>

            <section className="rounded-2xl border bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-sm font-semibold text-gray-800">Rate this bus</div>
                <div className="text-sm font-semibold text-yellow-600">⭐ {avgRating.toFixed(1)}</div>
              </div>
              <div className="mb-3 flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="rounded-md p-1 transition hover:bg-yellow-50"
                  >
                    <Star
                      size={20}
                      className={star <= rating ? "fill-yellow-500 text-yellow-500" : "text-gray-300"}
                    />
                  </button>
                ))}
              </div>
              <textarea
                className="w-full rounded-xl border border-gray-200 p-3 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-orange-300 focus:ring focus:ring-orange-200"
                rows="3"
                placeholder="Write feedback..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
              <button
                type="button"
                onClick={submitFeedback}
                className="mt-3 w-full rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
              >
                Submit Feedback
              </button>
            </section>

            <section className="rounded-2xl border bg-white p-4">
              <div className="mb-3 text-sm font-semibold text-gray-800">Passenger feedback</div>
              <div className="space-y-3">
                {previousRatings.map((item, index) => (
                  <div key={index} className="rounded-xl border bg-gray-50 p-3">
                    <div className="mb-1 text-sm text-yellow-500">{"⭐".repeat(item.rating)}</div>
                    <div className="text-sm text-gray-600">{item.comment}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* ── DESKTOP LAYOUT ── */}
      <div className="hidden h-full lg:block">
        <div className="h-full p-4 md:p-5">
          <div className="flex h-full gap-4">
            <aside className="w-[360px] shrink-0 overflow-hidden rounded-2xl border bg-white shadow-sm">
              <div className="border-b bg-gradient-to-r from-orange-500 to-orange-400 px-5 py-5 text-white">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2">
                    <BusFront size={22} />
                  </div>
                  <div>
                    <div className="text-2xl font-bold">Bus #{bus.id}</div>
                    <div className="text-sm text-orange-50">Route {bus.route_id} monitoring</div>
                  </div>
                </div>
              </div>

              <div className="h-[calc(100%-84px)] space-y-4 overflow-y-auto px-4 py-4">
                <section className="rounded-xl border bg-orange-50/70 p-4">
                  <div className="mb-3 text-sm font-semibold text-gray-800">Live details</div>
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-white p-2 text-orange-500 shadow-sm">
                        <MapPin size={16} />
                      </div>
                      <div>
                        <div className="text-xs text-gray-500">Current location</div>
                        <div className="text-sm font-medium text-gray-800">{locationName}</div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/70 bg-white/80 px-3 py-2">
                      <div className="text-xs text-gray-500">Live update status</div>
                      <div className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusBadgeClass()}`}>
                        {getStatusBadgeText()}
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        Last updated: {formatLastUpdated(lastUpdated)}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg bg-white p-3 shadow-sm">
                        <div className="text-xs text-gray-500">Next stop</div>
                        <div className="mt-1 text-sm font-semibold text-gray-800">
                          {bus.nextStop || "--"}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white p-3 shadow-sm">
                        <div className="text-xs text-gray-500">Status</div>
                        <div className={`mt-1 text-sm font-semibold ${bus.halted ? "text-orange-600" : "text-green-600"}`}>
                          {bus.halted ? "HALTED" : "MOVING"}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white p-3 shadow-sm">
                        <div className="flex items-center gap-1 text-xs text-gray-500">
                          <Clock3 size={13} /> ETA
                        </div>
                        <div className="mt-1 text-sm font-semibold text-gray-800">
                          {formatETA(bus.eta)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white p-3 shadow-sm">
                        <div className="flex items-center gap-1 text-xs text-gray-500">
                          <Gauge size={13} /> Speed
                        </div>
                        <div className="mt-1 text-sm font-semibold text-gray-800">
                          {formatSpeed(bus.speed)}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-xl border bg-white p-4">
                  <button
                    onClick={toggleBookmark}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                      bookmarked
                        ? "border-yellow-300 bg-yellow-50 text-yellow-700"
                        : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <Bookmark size={18} />
                    {bookmarked ? "Bookmarked" : "Bookmark Bus"}
                  </button>
                </section>

                <section className="rounded-xl border bg-white p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="text-sm font-semibold text-gray-800">Rate this bus</div>
                    <div className="text-sm font-semibold text-yellow-600">⭐ {avgRating.toFixed(1)}</div>
                  </div>
                  <div className="mb-3 flex gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        className="rounded-md p-1 transition hover:bg-yellow-50"
                      >
                        <Star
                          size={20}
                          className={star <= rating ? "fill-yellow-500 text-yellow-500" : "text-gray-300"}
                        />
                      </button>
                    ))}
                  </div>
                  <textarea
                    className="w-full rounded-xl border border-gray-200 p-3 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-orange-300 focus:ring focus:ring-orange-200"
                    rows="3"
                    placeholder="Write feedback..."
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={submitFeedback}
                    className="mt-3 w-full rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
                  >
                    Submit Feedback
                  </button>
                </section>

                <section className="rounded-xl border bg-white p-4">
                  <div className="mb-3 text-sm font-semibold text-gray-800">Passenger feedback</div>
                  <div className="space-y-3">
                    {previousRatings.map((item, index) => (
                      <div key={index} className="rounded-xl border bg-gray-50 p-3">
                        <div className="mb-1 text-sm text-yellow-500">{"⭐".repeat(item.rating)}</div>
                        <div className="text-sm text-gray-600">{item.comment}</div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </aside>

            <main className="min-h-[420px] flex-1">
              <div className="flex h-full flex-col rounded-2xl border bg-white p-3 shadow-sm">
                <div className="mb-3 flex items-center justify-between rounded-xl border bg-gray-50 px-4 py-3">
                  <div>
                    <div className="text-sm font-semibold text-gray-800">Live map view</div>
                    <div className="text-xs text-gray-500">Bus position updates in real time</div>
                  </div>
                  <div className="text-right">
                    <div className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${getStatusBadgeClass()}`}>
                      {getStatusBadgeText()}
                    </div>
                    <div className="mt-1 text-[11px] text-gray-500">
                      Updated {formatLastUpdated(lastUpdated)}
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-hidden rounded-xl border">
                  <MapContainer
                    center={[bus.lat, bus.lng]}
                    zoom={14}
                    style={{ height: "100%", width: "100%" }}
                  >
                    <TileLayer
                      attribution="&copy; OpenStreetMap"
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <Marker position={[bus.lat, bus.lng]} icon={busIcon} />
                    <MapControls lat={bus.lat} lng={bus.lng} />
                  </MapContainer>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}