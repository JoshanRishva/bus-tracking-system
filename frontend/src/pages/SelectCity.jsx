import { useEffect, useMemo, useState } from "react";
import { Loader2, MapPin, Navigation, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useCity } from "../context/CityContext";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:3000";

export default function SelectCity() {
  const navigate = useNavigate();
  const { selectedCity, setSelectedCity } = useCity();

  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState("");
  const [gpsError, setGpsError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    async function fetchCities() {
      try {
        setLoading(true);
        setError("");

        const res = await fetch(`${API_BASE}/api/cities`, {
          method: "GET",
          credentials: "include",
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.message || "Failed to fetch cities");
        }

        setCities(data.data || []);
      } catch (err) {
        setError(err.message || "Something went wrong while loading cities");
      } finally {
        setLoading(false);
      }
    }

    fetchCities();
  }, []);

  const filteredCities = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (!q) return cities;

    return cities.filter((city) => {
      const name = (city.name || "").toLowerCase();
      const state = (city.state || "").toLowerCase();
      const country = (city.country || "").toLowerCase();

      return (
        name.includes(q) ||
        state.includes(q) ||
        country.includes(q)
      );
    });
  }, [cities, search]);

  function handleSelect(city) {
    setSelectedCity(city);
    navigate("/dashboard");
  }

  function handleUseMyLocation() {
    setGpsError("");

    if (!navigator.geolocation) {
      setGpsError("Geolocation is not supported in this browser.");
      return;
    }

    setGpsLoading(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;

          const res = await fetch(`${API_BASE}/api/cities/detect`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({ lat, lng }),
          });

          const data = await res.json().catch(() => ({}));

          if (!res.ok) {
            throw new Error(
              data.message || "Could not detect a supported city from your location"
            );
          }

          const city = data.city || data.data;

          if (!city) {
            throw new Error("City not found in response");
          }

          setSelectedCity(city);
          navigate("/dashboard");
        } catch (err) {
          setGpsError(err.message || "Unable to detect city from your location");
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        let message = "Unable to access your location.";

        if (err.code === 1) {
          message = "Location permission denied. Please allow location access.";
        } else if (err.code === 2) {
          message = "Location unavailable. Please try again.";
        } else if (err.code === 3) {
          message = "Location request timed out. Please try again.";
        }

        setGpsError(message);
        setGpsLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-100 px-5 py-8 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-100 text-orange-500 shadow-sm">
            <MapPin size={28} />
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-gray-800 sm:text-4xl">
            Select Your City
          </h1>

          <p className="mt-2 text-sm text-gray-500 sm:text-base">
            Use your current location or choose a city manually.
          </p>
        </div>

        {selectedCity && (
          <div className="mb-5 rounded-2xl border border-orange-100 bg-white px-5 py-4 shadow-sm">
            <p className="text-sm font-medium text-gray-500">
              Currently selected city
            </p>
            <p className="mt-1 text-xl font-semibold text-orange-600">
              {selectedCity.name}, {selectedCity.state}
            </p>
          </div>
        )}

        <div className="rounded-3xl border border-orange-100 bg-white p-6 shadow-xl sm:p-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-gray-800">
              Choose how you want to continue
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Detect your city automatically or search from available cities.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            <div>
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={gpsLoading || loading}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-500 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {gpsLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Detecting...
                  </>
                ) : (
                  <>
                    <Navigation size={18} />
                    Use My Location
                  </>
                )}
              </button>
            </div>

            <div className="relative">
              <Search
                size={18}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                placeholder="Search city or state..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-2xl border border-gray-200 bg-white py-3 pl-11 pr-4 text-gray-700 shadow-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
              />
            </div>
          </div>

          {gpsError && (
            <div className="mt-4 rounded-2xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-700">
              {gpsError}
            </div>
          )}

          {loading && (
            <div className="py-10 text-center text-gray-500">
              Loading cities...
            </div>
          )}

          {!loading && error && (
            <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {!loading && !error && (
            <div className="mt-8">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                  Available cities
                </h3>
                <span className="text-sm text-gray-400">
                  {filteredCities.length} found
                </span>
              </div>

              {filteredCities.length === 0 ? (
                <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-6 text-center text-gray-500">
                  No cities match your search.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {filteredCities.map((city) => {
                    const isActive = selectedCity?.id === city.id;

                    return (
                      <button
                        key={city.id}
                        onClick={() => handleSelect(city)}
                        className={`rounded-2xl border p-5 text-left shadow-sm transition ${
                          isActive
                            ? "border-orange-400 bg-orange-50"
                            : "border-gray-200 bg-white hover:border-orange-300 hover:bg-orange-50 hover:shadow-md"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xl font-semibold text-gray-800">
                              {city.name}
                            </p>
                            <p className="mt-1 text-sm text-gray-500">
                              {city.state}
                            </p>
                            {city.country && (
                              <p className="mt-1 text-xs text-gray-400">
                                {city.country}
                              </p>
                            )}
                          </div>

                          <div className="rounded-full bg-orange-100 p-2 text-orange-500">
                            <MapPin size={18} />
                          </div>
                        </div>

                        <div className="mt-5 flex items-center justify-between">
                          <p className="text-sm text-gray-500">
                            Load buses and live routes
                          </p>
                          <span className="text-sm font-medium text-orange-600">
                            Select
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}