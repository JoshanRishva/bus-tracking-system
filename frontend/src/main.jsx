import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import "leaflet/dist/leaflet.css";
import { CityProvider } from "./context/CityContext.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <CityProvider>
    <App />
    </CityProvider>
  </StrictMode>
);