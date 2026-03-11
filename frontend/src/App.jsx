import { BrowserRouter, Routes, Route } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Monitor from "./pages/Monitor";
import EditBus from "./pages/EditBus";
import ChatBot from "./components/ChatBot"
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/edit-bus/:id" element={<EditBus />} />

        {/* Monitor Page */}
        <Route path="/monitor/:busId" element={<Monitor />} />

        <Route path="/chat" element={<ChatBot />} />

      </Routes>
    </BrowserRouter>
  );
}