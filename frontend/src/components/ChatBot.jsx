import { useState } from "react";

const API_BASE = "http://localhost:3000";

export default function BusChatbot() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const addAssistantMessage = (text) => {
    setMessages((prev) => [...prev, { role: "assistant", text }]);
  };

  const sendMessage = async () => {
    const finalMessage = input.trim();
    if (!finalMessage || loading) return;

    const selectedCity = JSON.parse(localStorage.getItem("city"));

    setMessages((prev) => [...prev, { role: "user", text: finalMessage }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: finalMessage,
          cityId: selectedCity?.id, // ✅ send city
        }),
      });

      const data = await res.json();

      addAssistantMessage(data.reply || "No response");

    } catch (err) {
      addAssistantMessage("Server error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.chatBox}>
        <div style={styles.header}>🚌 Bus Assistant</div>

        <div style={styles.messages}>
          {messages.map((msg, i) => (
            <div
              key={i}
              style={{
                ...styles.message,
                alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
                background: msg.role === "user" ? "#007bff" : "#eee",
                color: msg.role === "user" ? "#fff" : "#000",
              }}
            >
              {msg.text}
            </div>
          ))}
          {loading && <div>Typing...</div>}
        </div>

        <div style={styles.inputArea}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about bus..."
            style={styles.input}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
          />
          <button onClick={sendMessage} style={styles.button}>
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: { display: "flex", justifyContent: "center", marginTop: 50 },
  chatBox: { width: 400, height: 500, border: "1px solid #ccc", display: "flex", flexDirection: "column" },
  header: { padding: 10, background: "#007bff", color: "#fff", textAlign: "center" },
  messages: { flex: 1, padding: 10, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 },
  message: { padding: 10, borderRadius: 10, maxWidth: "70%" },
  inputArea: { display: "flex" },
  input: { flex: 1, padding: 10 },
  button: { padding: 10, background: "#007bff", color: "#fff", border: "none" },
};