import { useState } from "react";
import { Link } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5001";

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // 1) Register (public register -> passenger)
      const regRes = await fetch(`${API_BASE}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name, email, password }),
      });

      if (!regRes.ok) {
        const data = await regRes.json().catch(() => ({}));
        throw new Error(data.message || "Registration failed");
      }

      // 2) Auto login immediately
      const loginRes = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      if (!loginRes.ok) {
        // if auto-login fails, still allow user to go login
        window.location.href = "/login";
        return;
      }

      // 3) Go dashboard
      window.location.href = "/dashboard";
    } catch (err) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white">
      <div className="flex min-h-screen justify-center">
        {/* Left image */}
        <div
          className="hidden bg-cover lg:block lg:w-2/3"
          style={{
            backgroundImage:
              "url(https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1600&q=80)",
          }}
        >
          <div className="flex h-full items-center bg-orange-900/60 px-20">
            <div>
              <h2 className="text-4xl font-bold text-white">Bus Tracker 🚍</h2>
              <p className="mt-3 max-w-xl text-orange-100">
                Create an account to track buses in real-time.
              </p>
            </div>
          </div>
        </div>

        {/* Right panel */}
        <div className="flex w-full max-w-md items-center px-6 lg:w-2/6">
          <div className="w-full">
            <div className="text-center">
              <h2 className="text-4xl font-bold text-orange-500">Register</h2>
              <p className="mt-3 text-gray-500">Create your account</p>
            </div>

            <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
              {error && (
                <div className="rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm text-gray-600">Name</label>
                <input
                  className="block w-full rounded-md border border-gray-200 bg-white px-4 py-2 text-gray-700 placeholder-gray-400
                             focus:border-orange-400 focus:outline-none focus:ring focus:ring-orange-300/50"
                  type="text"
                  placeholder="Your Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-600">
                  Email Address
                </label>
                <input
                  className="block w-full rounded-md border border-gray-200 bg-white px-4 py-2 text-gray-700 placeholder-gray-400
                             focus:border-orange-400 focus:outline-none focus:ring focus:ring-orange-300/50"
                  type="email"
                  placeholder="example@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-600">Password</label>
                <input
                  className="block w-full rounded-md border border-gray-200 bg-white px-4 py-2 text-gray-700 placeholder-gray-400
                             focus:border-orange-400 focus:outline-none focus:ring focus:ring-orange-300/50"
                  type="password"
                  placeholder="Create Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <button
                disabled={loading}
                className="w-full rounded-md bg-orange-500 px-4 py-2 font-semibold text-white transition
                           hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? "Creating..." : "Create Account"}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-gray-400">
              Already have an account?{" "}
              <Link to="/login" className="text-orange-500 hover:underline">
                Login
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}