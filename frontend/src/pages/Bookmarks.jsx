import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import { ArrowLeft, Bookmark, BusFront } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:3000";
const SOCKET_URL = API_BASE;

function formatEta(x) {
  if (x == null) return "--";
  const n = Number(x);
  if (Number.isNaN(n) || n <= 0) return "--";
  if (n < 60) return `${n.toFixed(0)}s`;
  return `${(n / 60).toFixed(1)}m`;
}

function statusBadge(status) {
  const s = (status || "").toLowerCase();
  if (s === "moving") return "bg-green-50 text-green-700 border-green-200";
  if (s === "halted") return "bg-orange-50 text-orange-700 border-orange-200";
  return "bg-gray-50 text-gray-700 border-gray-200";
}

export default function Bookmarks() {
  const navigate = useNavigate();

  const [user, setUser]           = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [buses, setBuses]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [socketStatus, setSocketStatus] = useState("disconnected");

  // ── Fetch current user ──────────────────────────────────────────────────────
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
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    }
    fetchUser();
  }, []);

  // ── Fetch bookmarked buses ──────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;

    async function fetchBookmarks() {
      try {
        setLoading(true);
        const res  = await fetch(`${API_BASE}/api/buses/bookmarks/${user.id}`);
        const json = await res.json();
        const rows = Array.isArray(json) ? json : [];

        setBuses(rows.map((b) => ({
          id:          Number(b.bus_id || b.id),
          routeId:     b.route_id ?? "--",
          cityId:      Number(b.city_id),
          currentStop: b.currentStop ?? "--",
          nextStop:    b.nextStop    ?? "--",
          eta:         Number(b.eta  ?? 0),
          status:      "moving",
        })));
      } catch (err) {
        console.error("Failed to fetch bookmarks:", err);
        setBuses([]);
      } finally {
        setLoading(false);
      }
    }

    fetchBookmarks();
  }, [user]);

  // ── Socket live updates ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!user || buses.length === 0) return;

    const selectedCity = JSON.parse(localStorage.getItem("selectedCity") || "null");

    const s = io(SOCKET_URL, { withCredentials: true });

    s.on("connect", () => {
      setSocketStatus("connected");
      if (selectedCity?.id) {
        s.emit("joinCity", Number(selectedCity.id));
      }
    });

    s.on("disconnect", () => setSocketStatus("disconnected"));

    s.on("bus:update", (payload) => {
      if (!payload || payload.id == null) return;

      const id     = Number(payload.id);
      const halted = payload.halted != null ? Number(payload.halted) : undefined;
      const status = halted === 1 ? "halted" : halted === 0 ? "moving" : undefined;

      setBuses((prev) => {
        const idx = prev.findIndex((b) => b.id === id);
        if (idx === -1) return prev;

        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          currentStop: payload.currentStop ?? copy[idx].currentStop,
          nextStop:    payload.nextStop    ?? copy[idx].nextStop,
          eta:         payload.eta != null ? Number(payload.eta) : copy[idx].eta,
          status:      status              ?? copy[idx].status,
          lat:         payload.lat != null ? Number(payload.lat) : copy[idx].lat,
          lng:         payload.lng != null ? Number(payload.lng) : copy[idx].lng,
        };
        return copy;
      });
    });

    return () => {
      if (selectedCity?.id) s.emit("leaveCity", selectedCity.id);
      s.disconnect();
    };
  }, [user, buses.length]);

  // ── Remove bookmark ─────────────────────────────────────────────────────────
  async function removeBookmark(busId) {
    try {
      const res = await fetch(`${API_BASE}/api/buses/bookmark/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: user.id, bus_id: busId }),
      });
      const data = await res.json();
      if (data.success && data.action === "removed") {
        setBuses((prev) => prev.filter((b) => b.id !== busId));
      }
    } catch (err) {
      console.error("Remove bookmark failed:", err);
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <div className="rounded-xl border bg-white px-6 py-4 text-gray-600 shadow-sm">
          Loading...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b bg-white/95 shadow-sm backdrop-blur">
        <div className="w-full px-4 py-3 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="rounded-md border border-gray-200 p-2 hover:bg-gray-100"
            >
              <ArrowLeft size={20} className="text-gray-700" />
            </button>

            <div className="flex items-center gap-2">
              <Bookmark size={20} className="text-orange-500" />
              <div className="text-xl font-bold text-orange-500">Bookmarks</div>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  socketStatus === "connected" ? "bg-green-500" : "bg-gray-400"
                }`}
              />
              <span className="text-sm text-gray-600">
                {socketStatus === "connected" ? "Live" : "Offline"}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="w-full px-4 py-5 sm:px-6 lg:px-10">
        {/* Stats */}
        <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border bg-white p-4 shadow-sm">
            <div className="text-sm text-gray-500">Bookmarked buses</div>
            <div className="mt-1 text-2xl font-bold text-gray-800">
              {buses.length}
            </div>
          </div>
          <div className="rounded-lg border bg-white p-4 shadow-sm">
            <div className="text-sm text-gray-500">Moving</div>
            <div className="mt-1 text-2xl font-bold text-gray-800">
              {buses.filter((b) => b.status === "moving").length}
            </div>
          </div>
        </div>

        {/* Bus list */}
        <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-lg font-semibold text-gray-800">
              Your bookmarked buses
            </h2>
            <div className="text-sm text-gray-500">
              {loading ? "Loading..." : `${buses.length} buses`}
            </div>
          </div>

          {loading ? (
            <div className="px-4 py-8 text-center text-gray-500">
              Loading bookmarks...
            </div>
          ) : buses.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-500">
                <BusFront size={22} />
              </div>
              <div className="text-base font-semibold text-gray-800">
                No bookmarks yet
              </div>
              <div className="mt-1 text-sm text-gray-500">
                Go to a bus monitor page and bookmark buses to see them here.
              </div>
              <button
                onClick={() => navigate("/dashboard")}
                className="mt-4 rounded-md bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
              >
                Go to Dashboard
              </button>
            </div>
          ) : (
            <div className="divide-y">
              {buses.map((b) => (
                <div
                  key={b.id}
                  className="px-4 py-4 transition hover:bg-orange-50"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="font-semibold text-gray-800">
                          Bus {b.id}
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-xs ${statusBadge(b.status)}`}
                        >
                          {(b.status || "unknown").toUpperCase()}
                        </span>
                        <span className="text-xs text-gray-500">
                          Route {b.routeId ?? "--"}
                        </span>
                      </div>

                      <div className="mt-2 text-sm text-gray-600">
                        <div className="break-words">
                          <span className="font-medium">Now:</span>{" "}
                          {b.currentStop || "--"}
                        </div>
                        <div className="mt-1 break-words">
                          <span className="font-medium">Next:</span>{" "}
                          {b.nextStop || "--"}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 lg:items-end">
                      <div className="text-sm font-semibold text-orange-600">
                        ETA: {formatEta(b.eta)}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => navigate(`/monitor/${b.id}`)}
                          className="rounded-md bg-orange-500 px-3 py-2 text-sm font-medium text-white hover:bg-orange-600"
                        >
                          Monitor
                        </button>
                        <button
                          onClick={() => removeBookmark(b.id)}
                          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}