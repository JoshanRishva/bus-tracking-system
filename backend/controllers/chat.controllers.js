require("dotenv").config();
const fetch = require("node-fetch");
const pool = require("../config/db");

// normalize "bus2" → "2"
function normalizeBusNumber(input) {
  if (!input) return null;
  return input.replace(/[^0-9]/g, "");
}

exports.chatHandler = async (req, res) => {
  const { message, cityId } = req.body;

  try {
    console.log("MESSAGE:", message);
    console.log("CITY:", cityId);

    if (!cityId) {
      return res.json({
        success: false,
        reply: "City not selected",
      });
    }

    // 🧠 AI TOOL (only location intent)
    const tools = [
      {
        type: "function",
        function: {
          name: "get_bus_location",
          description: "Get current bus next stop",
          parameters: {
            type: "object",
            properties: {
              busNumber: { type: "string" },
            },
            required: ["busNumber"],
          },
        },
      },
    ];

    // 🔥 STEP 1: AI decides if query is valid
    const aiRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          {
            role: "system",
            content: `
You are a bus assistant.

Rules:
- User already selected city
- NEVER ask for city
- ONLY detect bus number
- If no bus number → ask "Which bus number?"
- If user asks location → call get_bus_location
            `,
          },
          { role: "user", content: message },
        ],
        tools,
        tool_choice: "auto",
      }),
    });

    const aiData = await aiRes.json();
    const toolCall = aiData?.choices?.[0]?.message?.tool_calls?.[0];

    // ❌ No tool detected
    if (!toolCall) {
      return res.json({
        success: false,
        reply: "Please ask like: 'Where is bus 1'",
      });
    }

    // 🔐 Parse arguments
    let args = {};
    try {
      args = JSON.parse(toolCall.function.arguments);
    } catch (e) {
      return res.json({
        success: false,
        reply: "Invalid input. Try: bus 1",
      });
    }

    if (!args.busNumber) {
      return res.json({
        success: false,
        reply: "Which bus number?",
      });
    }

    const busNumber = normalizeBusNumber(args.busNumber);

    if (!busNumber) {
      return res.json({
        success: false,
        reply: "Invalid bus number",
      });
    }

    // 🔥 DB QUERY (GET NEXT STOP)
    let dbRes;
    try {
      dbRes = await pool.query(
        `
        SELECT 
          b.bus_number,
          bl.next_stop_id
        FROM buses b
        JOIN bus_live_locations bl ON b.id = bl.bus_id
        WHERE b.id = $1 AND b.city_id = $2
        `,
        [busNumber, cityId]
      );
    } catch (dbErr) {
      console.error("DB ERROR:", dbErr);
      return res.status(500).json({
        success: false,
        reply: "Database error",
      });
    }

    if (dbRes.rows.length === 0) {
      return res.json({
        success: false,
        reply: `No data found for bus ${busNumber}`,
      });
    }

    const row = dbRes.rows[0];

    // ✅ FINAL RESPONSE (NO AI SECOND CALL)
    return res.json({
      success: true,
      reply: `Bus ${row.bus_number} is near Stop ${row.next_stop_id}`,
    });

  } catch (err) {
    console.error("SERVER ERROR:", err);

    return res.status(500).json({
      success: false,
      reply: "Something went wrong",
    });
  }
};