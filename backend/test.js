const fetch = require("node-fetch");
require("dotenv").config();
// ⚠️ NEVER hardcode API key like before
const API_KEY = process.env.GROQ_API_KEY;

async function test() {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant", // ✅ WORKING MODEL
        messages: [
          { role: "user", content: "what is ur name" }
        ],
      }),
    });

    const data = await res.json();
    console.log(JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Error:", err);
  }
}

test();