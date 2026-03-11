import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5001";

export default function EditBus() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    route_id: "",
    current_latitude: "",
    current_longitude: "",
    current_stop_index: "",
    status: "active",
  });

  useEffect(() => {
    async function fetchBus() {
      try {
        setLoading(true);
        setError("");

        const res = await fetch(`${API_BASE}/api/buses/${id}`, {
          method: "GET",
          credentials: "include",
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.message || "Failed to fetch bus");
        }

        setForm({
          route_id: data.route_id ?? "",
          current_latitude: data.current_latitude ?? "",
          current_longitude: data.current_longitude ?? "",
          current_stop_index: data.current_stop_index ?? "",
          status: data.status ?? "active",
        });
      } catch (err) {
        console.error("Fetch bus error:", err);
        setError(err.message || "Something went wrong");
      } finally {
        setLoading(false);
      }
    }

    fetchBus();
  }, [id]);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    try {
      setSaving(true);
      setError("");

      const payload = {
        route_id: form.route_id === "" ? null : Number(form.route_id),
        current_latitude:
          form.current_latitude === "" ? null : Number(form.current_latitude),
        current_longitude:
          form.current_longitude === "" ? null : Number(form.current_longitude),
        current_stop_index:
          form.current_stop_index === "" ? 0 : Number(form.current_stop_index),
        status: form.status || "active",
      };

      const res = await fetch(`${API_BASE}/api/buses/update/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.message || "Failed to update bus");
      }

      alert("Bus updated successfully");
      navigate("/dashboard");
    } catch (err) {
      console.error("Update bus error:", err);
      setError(err.message || "Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
        <div className="rounded-2xl border bg-white px-6 py-5 text-gray-600 shadow-sm">
          Loading bus details...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 px-4 py-6 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-2xl rounded-2xl border bg-white shadow-sm">
        <div className="rounded-t-2xl bg-orange-500 px-6 py-5 text-white">
          <h1 className="text-2xl font-bold">Edit Bus #{id}</h1>
          <p className="mt-1 text-sm text-orange-100">
            Update route and live bus details
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-6 py-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Route ID
            </label>
            <input
              type="number"
              name="route_id"
              value={form.route_id}
              onChange={handleChange}
              className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-gray-700 outline-none focus:border-orange-400 focus:ring focus:ring-orange-200"
              placeholder="Enter route id"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Current Latitude
              </label>
              <input
                type="number"
                step="any"
                name="current_latitude"
                value={form.current_latitude}
                onChange={handleChange}
                className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-gray-700 outline-none focus:border-orange-400 focus:ring focus:ring-orange-200"
                placeholder="Enter latitude"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Current Longitude
              </label>
              <input
                type="number"
                step="any"
                name="current_longitude"
                value={form.current_longitude}
                onChange={handleChange}
                className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-gray-700 outline-none focus:border-orange-400 focus:ring focus:ring-orange-200"
                placeholder="Enter longitude"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Current Stop Index
            </label>
            <input
              type="number"
              name="current_stop_index"
              value={form.current_stop_index}
              onChange={handleChange}
              className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-gray-700 outline-none focus:border-orange-400 focus:ring focus:ring-orange-200"
              placeholder="Enter current stop index"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Status
            </label>
            <select
              name="status"
              value={form.status}
              onChange={handleChange}
              className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-gray-700 outline-none focus:border-orange-400 focus:ring focus:ring-orange-200"
            >
              <option value="active">Active</option>
              <option value="halted">Halted</option>
            </select>
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-orange-500 px-5 py-2.5 font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>

            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="rounded-lg border border-gray-200 bg-white px-5 py-2.5 font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}