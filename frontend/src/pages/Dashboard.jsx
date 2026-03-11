import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { useNavigate } from "react-router-dom";
import { Menu } from "lucide-react";
import SidebarMenu from "../components/SidebarMenu";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5001";
const SOCKET_URL = API_BASE;

export default function Dashboard() {
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);

  const [socketStatus, setSocketStatus] = useState("disconnected");
  const [loadingBuses, setLoadingBuses] = useState(true);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");

  const [buses, setBuses] = useState([]);

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const isOperator = user?.role === "operator";

  useEffect(() => {
    async function fetchCurrentUser() {
      try {
        const res = await fetch(`${API_BASE}/api/auth/me`, {
          method: "GET",
          credentials: "include",
        });

        if (!res.ok) {
          setUser(null);
          return;
        }

        const data = await res.json();
        setUser(data.user || null);
      } catch (err) {
        console.error("Failed to fetch current user:", err);
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    }

    fetchCurrentUser();
  }, []);

  useEffect(() => {
    const s = io(SOCKET_URL, {
      withCredentials: true,
    });

    s.on("connect", () => {
      console.log("socket connected:", s.id);
      setSocketStatus("connected");
    });

    s.on("disconnect", (reason) => {
      console.log("socket disconnected:", reason);
      setSocketStatus("disconnected");
    });

    s.on("connect_error", (err) => {
      console.error("socket connect error:", err.message);
    });

    s.on("bus:update", (payload) => {
      if (!payload || payload.id == null) return;

      setLoadingBuses(false);

      const id = Number(payload.id);

      const routeId =
        payload.routeId != null
          ? Number(payload.routeId)
          : payload.route_id != null
          ? Number(payload.route_id)
          : undefined;

      const halted =
        payload.halted != null ? Number(payload.halted) : undefined;

      const status =
        halted === 1 ? "halted" : halted === 0 ? "moving" : undefined;

      const nextData = {
        id,
        routeId,
        eta: payload.eta != null ? Number(payload.eta) : undefined,
        status,
        currentStop: payload.currentStop,
        nextStop: payload.nextStop,
      };

      setBuses((prev) => {
        const idx = prev.findIndex((b) => b.id === id);

        if (idx === -1) {
          return [
            {
              id,
              routeId: routeId ?? "--",
              currentStop: nextData.currentStop ?? "--",
              nextStop: nextData.nextStop ?? "--",
              eta: nextData.eta ?? 0,
              status: status ?? "moving",
            },
            ...prev,
          ];
        }

        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          routeId: routeId ?? copy[idx].routeId,
          eta: nextData.eta ?? copy[idx].eta,
          status: status ?? copy[idx].status,
          currentStop: nextData.currentStop ?? copy[idx].currentStop,
          nextStop: nextData.nextStop ?? copy[idx].nextStop,
        };
        return copy;
      });
    });

    s.on("bus:update_all", (arr) => {
      if (!Array.isArray(arr)) return;

      setLoadingBuses(false);

      setBuses(
        arr.map((x) => ({
          id: Number(x.id),
          routeId:
            x.routeId != null || x.route_id != null
              ? Number(x.routeId ?? x.route_id)
              : "--",
          currentStop: x.currentStop ?? "--",
          nextStop: x.nextStop ?? "--",
          eta: Number(x.eta ?? 0),
          status: Number(x.halted ?? 0) === 1 ? "halted" : "moving",
        }))
      );
    });

    return () => s.disconnect();
  }, []);

  const filtered = useMemo(() => {
    return buses.filter((b) => {
      const cur = (b.currentStop || "").toLowerCase();
      const nxt = (b.nextStop || "").toLowerCase();
      const q = query.toLowerCase();
      const f = from.toLowerCase();
      const t = to.toLowerCase();

      const matchQuery =
        !query ||
        String(b.id).includes(query) ||
        cur.includes(q) ||
        nxt.includes(q);

      const matchFrom = !from || cur.includes(f) || nxt.includes(f);
      const matchTo = !to || nxt.includes(t) || cur.includes(t);

      return matchQuery && matchFrom && matchTo;
    });
  }, [buses, from, to, query]);

  function openBus(busId) {
    navigate(`/monitor/${busId}`);
  }

  function openEditBus(busId) {
    navigate(`/edit-bus/${busId}`);
  }

  async function handleStopBus(busId) {
    const confirmed = window.confirm(
      `Are you sure you want to stop Bus #${busId}?`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`${API_BASE}/api/buses/stop/${busId}`, {
        method: "PATCH",
        credentials: "include",
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        alert(data.message || "Failed to stop bus");
        return;
      }

      alert("Bus stopped successfully");

      setBuses((prev) =>
        prev.map((bus) =>
          bus.id === busId ? { ...bus, status: "halted" } : bus
        )
      );
    } catch (err) {
      console.error("Stop bus error:", err);
      alert("Something went wrong while stopping the bus");
    }
  }

  async function handleDeleteBus(busId) {
    const confirmed = window.confirm(
      `Are you sure you want to delete Bus #${busId}?\nThis action cannot be undone.`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`${API_BASE}/api/buses/delete/${busId}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        alert(data.message || "Failed to delete bus");
        return;
      }

      alert("Bus deleted successfully");
      setBuses((prev) => prev.filter((bus) => bus.id !== busId));
    } catch (err) {
      console.error("Delete bus error:", err);
      alert("Something went wrong while deleting the bus");
    }
  }

  function formatEta(x) {
    if (x == null) return "--";
    const n = Number(x);
    if (Number.isNaN(n)) return "--";
    if (n < 60) return `${n.toFixed(1)}s`;
    return `${(n / 60).toFixed(1)}m`;
  }

  function statusBadge(status) {
    const s = (status || "").toLowerCase();
    if (s === "moving") return "bg-green-50 text-green-700 border-green-200";
    if (s === "halted") return "bg-orange-50 text-orange-700 border-orange-200";
    return "bg-gray-50 text-gray-700 border-gray-200";
  }

  function handleAccount() {
    setMenuOpen(false);
    navigate("/account");
  }

  function handleBookmarks() {
    setMenuOpen(false);
    navigate("/bookmarks");
  }

  function handleOperatorMode() {
    setMenuOpen(false);
    navigate("/operator");
  }

  function handleHelp() {
    setMenuOpen(false);
    navigate("/help");
  }

  async function handleSignOut() {
    setMenuOpen(false);

    try {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch (err) {
      console.error("Logout failed:", err);
    }

    setUser(null);
    navigate("/login");
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <div className="rounded-xl bg-white px-6 py-4 shadow-sm border text-gray-600">
          Loading dashboard...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <SidebarMenu
  open={menuOpen}
  onClose={() => setMenuOpen(false)}
  onAccount={handleAccount}
  onBookmarks={handleBookmarks}
  onOperatorMode={handleOperatorMode}
  onHelp={handleHelp}
  onSignOut={handleSignOut}
  isOperator={isOperator}
/>

      <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur shadow-sm">
        <div className="w-full px-4 py-3 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setMenuOpen(true)}
              className="rounded-md border border-gray-200 p-2 hover:bg-gray-100"
            >
              <Menu size={22} className="text-gray-700" />
            </button>

            <div className="flex items-center gap-2">
              <div className="text-xl font-bold text-orange-500">
                Bus Tracker
              </div>
              <div className="text-xs text-gray-500">
                Realtime dashboard
              </div>
            </div>

            <div className="ml-auto flex items-center gap-4">
              {user && (
                <div className="text-sm text-gray-600">
                  Hello, <span className="font-semibold">{user.name}</span>
                  <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                    {user.role}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2">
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

          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <div className="flex w-full flex-1">
              <input
                className="w-full rounded-l-md border border-gray-200 bg-white px-4 py-2 text-gray-700 placeholder-gray-400 focus:border-orange-400 focus:outline-none focus:ring focus:ring-orange-300/50"
                placeholder="Search bus id / stop name..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />

              <button
                type="button"
                className="rounded-r-md bg-orange-500 px-4 py-2 font-semibold text-white hover:bg-orange-600"
              >
                Search
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              className="rounded-md border border-gray-200 bg-white px-4 py-2 text-gray-700 placeholder-gray-400 focus:border-orange-400 focus:outline-none focus:ring focus:ring-orange-300/50"
              placeholder="From (stop name)"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />

            <input
              className="rounded-md border border-gray-200 bg-white px-4 py-2 text-gray-700 placeholder-gray-400 focus:border-orange-400 focus:outline-none focus:ring focus:ring-orange-300/50"
              placeholder="To (stop name)"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />

            <button
              type="button"
              className="rounded-md bg-orange-500 px-4 py-2 font-semibold text-white hover:bg-orange-600"
            >
              Find Buses
            </button>
          </div>
        </div>
      </header>

      <main className="w-full px-4 py-5 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg border bg-white p-4 shadow-sm">
            <div className="text-sm text-gray-500">Active buses</div>
            <div className="mt-1 text-2xl font-bold text-gray-800">
              {buses.length}
            </div>
          </div>

          <div className="rounded-lg border bg-white p-4 shadow-sm">
            <div className="text-sm text-gray-500">Moving</div>
            <div className="mt-1 text-2xl font-bold text-gray-800">
              {buses.filter((b) => (b.status || "").toLowerCase() === "moving").length}
            </div>
          </div>

          <div className="rounded-lg border bg-white p-4 shadow-sm">
            <div className="text-sm text-gray-500">Halted</div>
            <div className="mt-1 text-2xl font-bold text-gray-800">
              {buses.filter((b) => (b.status || "").toLowerCase() === "halted").length}
            </div>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-lg border bg-white shadow-sm">
          <div className="flex flex-col gap-2 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-gray-800">Active buses</h2>
            <div className="text-sm text-gray-500">
              {loadingBuses ? "Loading..." : `Showing ${filtered.length} buses`}
            </div>
          </div>

          {loadingBuses ? (
            <div className="px-4 py-8 text-center text-gray-500">
              Loading live buses...
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-gray-500">
              No buses match your search. Try different From/To or clear filters.
            </div>
          ) : (
            <div className="divide-y">
              {filtered.map((b) => (
                <div
                  key={b.id}
                  className="px-4 py-4 transition hover:bg-orange-50"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="font-semibold text-gray-800">
                          Bus #{b.id}
                        </div>

                        <span
                          className={`rounded-full border px-2 py-0.5 text-xs ${statusBadge(
                            b.status
                          )}`}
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
                          onClick={() => openBus(b.id)}
                          className="rounded-md bg-orange-500 px-3 py-2 text-sm font-medium text-white hover:bg-orange-600"
                        >
                          Monitor
                        </button>

                        {isOperator && (
                          <>
                            <button
                              onClick={() => openEditBus(b.id)}
                              className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
                            >
                              Edit
                            </button>

                            <button
                              onClick={() => handleStopBus(b.id)}
                              className="rounded-md border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm font-medium text-yellow-700 hover:bg-yellow-100"
                            >
                              Stop
                            </button>

                            <button
                              onClick={() => handleDeleteBus(b.id)}
                              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
                            >
                              Delete
                            </button>
                          </>
                        )}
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