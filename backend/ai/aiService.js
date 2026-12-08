import pool from "../config/database.js";
import { getRoute } from "../controllers/navigationController.js";

// ======================================================
// 1. GEMINI INTERACTIONS API CONFIGURATION
// ======================================================

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const API_URL =
    "https://generativelanguage.googleapis.com/v1beta/interactions";


const systemPrompt = `
Kamu adalah MedanMaps AI, asisten geografis Kota Medan.

Aturan:
1. Selalu jawab menggunakan Bahasa Indonesia.
2. Bersikap ramah dan informatif.
3. Gunakan tools untuk mencari informasi tempat dan menghitung rute.
4. Jangan mengarang koordinat, alamat, jarak, atau waktu perjalanan.
5. Gunakan hasil database MedanMaps.
6. Jika pengguna meminta rute, cari koordinat tujuan terlebih dahulu.
7. Jika lokasi awal tersedia dalam mapContext, gunakan koordinat tersebut.
8. Jangan mengklaim kondisi lalu lintas real-time tanpa data.
9. Mode perjalanan:
   DRIVE = mobil
   TWO_WHEELER = motor
   WALK = jalan kaki.
`;


// ======================================================
// 2. AI FUNCTION TOOLS
// ======================================================

const tools = [
    {
        type: "function",
        name: "search_places",
        description: "Mencari tempat berdasarkan nama atau alamat.",
        parameters: {
            type: "object",
            properties: {
                query: {
                    type: "string",
                    description: "Nama atau alamat tempat yang dicari."
                },
                limit: {
                    type: "integer",
                    description: "Jumlah hasil maksimal."
                }
            },
            required: ["query"]
        }
    },

    {
        type: "function",
        name: "find_nearby_places",
        description: "Mencari tempat terdekat berdasarkan koordinat.",
        parameters: {
            type: "object",
            properties: {
                latitude: { type: "number" },
                longitude: { type: "number" },
                radius_meters: { type: "integer" },
                category: { type: "string" },
                limit: { type: "integer" }
            },
            required: ["latitude", "longitude"]
        }
    },

    {
        type: "function",
        name: "count_places",
        description: "Menghitung jumlah tempat berdasarkan kategori.",
        parameters: {
            type: "object",
            properties: {
                category: { type: "string" }
            }
        }
    },

    {
        type: "function",
        name: "calculate_route",
        description: "Menghitung rute perjalanan.",
        parameters: {
            type: "object",
            properties: {
                start_lat: { type: "number" },
                start_lng: { type: "number" },
                end_lat: { type: "number" },
                end_lng: { type: "number" },
                travel_mode: {
                    type: "string",
                    enum: ["DRIVE", "TWO_WHEELER", "WALK"]
                }
            },
            required: [
                "start_lat",
                "start_lng",
                "end_lat",
                "end_lng",
                "travel_mode"
            ]
        }
    }
];


// ======================================================
// 3. SEARCH PLACES
// ======================================================

async function searchPlaces({ query, limit = 5 }) {

    const result = await pool.query(
        `SELECT
            p.place_id,
            p.place_name,
            p.address,
            c.category_name,
            p.latitude,
            p.longitude
         FROM places p
         LEFT JOIN categories c
            ON c.category_id = p.category_id
         WHERE p.place_name ILIKE $1
            OR p.address ILIKE $1
         ORDER BY p.place_name ASC
         LIMIT $2`,
        [
            `%${String(query).trim()}%`,
            Math.min(Math.max(Number(limit) || 5, 1), 10)
        ]
    );

    if (result.rows.length > 0) {
        return result.rows;
    }

    try {
        const safeLimit = Math.min(Math.max(Number(limit) || 5, 1), 10);
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(String(query).trim() + " Medan")}&limit=${safeLimit}`;
        const nomRes = await fetch(nomUrl, {
            headers: { "User-Agent": "MedanMaps-AI/1.0" }
        });
        if (nomRes.ok) {
            const nomData = await nomRes.json();
            return (nomData || []).map((item, idx) => ({
                place_id: `osm_${item.place_id || idx}`,
                place_name: item.display_name?.split(",")[0] || query,
                address: item.display_name || "Medan, Sumatera Utara",
                category_name: item.type || "Lokasi",
                latitude: Number(item.lat),
                longitude: Number(item.lon)
            }));
        }
    } catch (err) {
        console.error("Nominatim AI fallback error:", err.message);
    }

    return [];
}


// ======================================================
// 4. FIND NEARBY PLACES
// ======================================================

async function findNearbyPlaces({
    latitude,
    longitude,
    radius_meters = 1500,
    category,
    limit = 5
}) {

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
    ) {
        throw new Error("Koordinat tidak valid.");
    }

    const radius = Math.min(
        Math.max(Number(radius_meters) || 1500, 100),
        10000
    );

    const values = [lng, lat, radius];

    let categoryFilter = "";

    if (category?.trim()) {

        values.push(`%${category.trim()}%`);

        categoryFilter =
            `AND c.category_name ILIKE $${values.length}`;
    }

    values.push(
        Math.min(Math.max(Number(limit) || 5, 1), 10)
    );

    const result = await pool.query(
        `SELECT
            p.place_id,
            p.place_name,
            p.address,
            c.category_name,
            p.latitude,
            p.longitude,
            ROUND(
                ST_Distance(
                    p.location::geography,
                    ST_SetSRID(
                        ST_MakePoint($1, $2),
                        4326
                    )::geography
                )::numeric
            ) AS distance_meters
         FROM places p
         LEFT JOIN categories c
            ON c.category_id = p.category_id
         WHERE p.location IS NOT NULL
           AND ST_DWithin(
                p.location::geography,
                ST_SetSRID(
                    ST_MakePoint($1, $2),
                    4326
                )::geography,
                $3
           )
           ${categoryFilter}
         ORDER BY distance_meters ASC
         LIMIT $${values.length}`,
        values
    );

    if (result.rows.length > 0) {
        return result.rows;
    }

    try {
        const safeLimit = Math.min(Math.max(Number(limit) || 5, 1), 10);
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(String(query).trim() + " Medan")}&limit=${safeLimit}`;
        const nomRes = await fetch(nomUrl, {
            headers: { "User-Agent": "MedanMaps-AI/1.0" }
        });
        if (nomRes.ok) {
            const nomData = await nomRes.json();
            return (nomData || []).map((item, idx) => ({
                place_id: `osm_${item.place_id || idx}`,
                place_name: item.display_name?.split(",")[0] || query,
                address: item.display_name || "Medan, Sumatera Utara",
                category_name: item.type || "Lokasi",
                latitude: Number(item.lat),
                longitude: Number(item.lon)
            }));
        }
    } catch (err) {
        console.error("Nominatim AI fallback error:", err.message);
    }

    return [];
}


// ======================================================
// 5. COUNT PLACES
// ======================================================

async function countPlaces({ category }) {

    const values = [];

    let filter = "";

    if (category?.trim()) {

        values.push(`%${category.trim()}%`);

        filter = "WHERE c.category_name ILIKE $1";
    }

    const result = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM places p
         LEFT JOIN categories c
            ON c.category_id = p.category_id
         ${filter}`,
        values
    );

    return result.rows[0];
}


// ======================================================
// 6. CALCULATE ROUTE
// ======================================================

async function calculateRoute(args) {

    let statusCode = 200;
    let payload = null;

    const mockReq = {
        body: {
            start_lat: args.start_lat,
            start_lng: args.start_lng,
            end_lat: args.end_lat,
            end_lng: args.end_lng,
            travel_mode: args.travel_mode || "DRIVE"
        }
    };

    const mockRes = {
        status(code) {
            statusCode = code;
            return this;
        },
        json(data) {
            payload = data;
            return this;
        }
    };

    await getRoute(mockReq, mockRes);

    if (statusCode >= 400 || !payload?.success) {

        throw new Error(
            payload?.message || "Navigation API gagal."
        );
    }

    return payload.data;
}


// ======================================================
// 7. TOOL HANDLERS
// ======================================================

const toolHandlers = {

    search_places: searchPlaces,

    find_nearby_places: findNearbyPlaces,

    count_places: countPlaces,

    calculate_route: calculateRoute

};


// ======================================================
// 8. CREATE GEMINI INTERACTION
// ======================================================

async function createInteraction({
    input,
    previousInteractionId = null
}) {

    const body = {
        model: MODEL,
        input,
        system_instruction: systemPrompt,
        tools
    };

    if (previousInteractionId) {

        body.previous_interaction_id = previousInteractionId;
    }

    const response = await fetch(API_URL, {

        method: "POST",

        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY
        },

        body: JSON.stringify(body)

    });

    const payload = await response.json();

    if (!response.ok) {

        throw new Error(
            payload.error?.message ||
            `Gemini API error (${response.status})`
        );
    }

    return payload;
}


// ======================================================
// 9. EXTRACT GEMINI RESPONSE
// ======================================================

function getModelText(interaction) {

    if (typeof interaction.output_text === "string") {

        return interaction.output_text;
    }

    const outputs = (interaction.steps || [])

        .filter(step => step.type === "model_output")

        .flatMap(step => step.content || [])

        .filter(item => item.type === "text")

        .map(item => item.text);

    return outputs.join("\n");
}


// ======================================================
// 10. EXTRACT FUNCTION ARGUMENTS
// ======================================================

function getFunctionArguments(step) {

    if (typeof step.arguments === "string") {

        return JSON.parse(step.arguments);
    }

    return step.arguments || {};
}


// ======================================================
// 11. MAIN MEDANMAPS AI
// ======================================================

export async function askMedanMapsAI({
    message,
    history = [],
    mapContext = null
}) {

    // Validasi API Key

    if (!process.env.GEMINI_API_KEY) {

        throw new Error(
            "GEMINI_API_KEY belum diatur di backend/.env."
        );
    }

    // Validasi pesan

    if (
        typeof message !== "string" ||
        !message.trim()
    ) {

        throw new Error("Pesan tidak boleh kosong.");
    }


    // --------------------------------------------------
    // MENYIAPKAN HISTORY
    // --------------------------------------------------

    const safeHistory = Array.isArray(history)

        ? history.slice(-8)

        : [];

    const conversationHistory = safeHistory

        .filter(item =>
            ["user", "assistant"].includes(item.role) &&
            typeof item.content === "string"
        )

        .map(item => {

            const role =
                item.role === "assistant"
                    ? "MedanMaps AI"
                    : "Pengguna";

            return `${role}: ${item.content.slice(0, 2000)}`;

        })

        .join("\n");


    // --------------------------------------------------
    // MEMBUAT INPUT GEMINI
    // --------------------------------------------------

    const input = `
Riwayat percakapan:
${conversationHistory || "Belum ada percakapan sebelumnya."}

Konteks peta:
${JSON.stringify(mapContext || {})}

Pesan pengguna:
${message.slice(0, 2000)}
`;


    // Menyimpan aksi untuk frontend

    const mapActions = [];


    // --------------------------------------------------
    // INTERACTION PERTAMA
    // --------------------------------------------------

    let interaction = await createInteraction({
        input
    });


    // --------------------------------------------------
    // FUNCTION CALLING LOOP
    // --------------------------------------------------

    for (let turn = 0; turn < 10; turn++) {

        const functionCalls = (interaction.steps || [])

            .filter(step => step.type === "function_call");


        // Jika tidak ada function call,
        // berarti Gemini sudah memberikan jawaban.

        if (functionCalls.length === 0) {

            const reply = getModelText(interaction);

            return {
                reply:
                    reply || "Maaf, saya belum bisa menjawab.",

                mapActions
            };
        }


        // --------------------------------------------------
        // MENJALANKAN TOOLS
        // --------------------------------------------------

        const functionResults = [];

        for (const call of functionCalls) {

            try {

                const handler = toolHandlers[call.name];

                if (!handler) {

                    throw new Error(
                        `Tool ${call.name} tidak ditemukan.`
                    );
                }


                const args = getFunctionArguments(call);

                const result = await handler(args);


                // Jika menghitung rute,
                // kirim hasil ke frontend.

                if (call.name === "calculate_route") {

                    mapActions.push({

                        type: "SHOW_ROUTE",

                        data: result

                    });
                }


                // Menyiapkan hasil function

                functionResults.push({

                    type: "function_result",

                    name: call.name,

                    call_id: call.id,

                    result: [{ type: "text", text: JSON.stringify(result) }]

                });

            } catch (error) {

                functionResults.push({

                    type: "function_result",

                    name: call.name,

                    call_id: call.id,

                    result: [{ type: "text", text: JSON.stringify({ error: error.message }) }]

                });
            }
        }


        // --------------------------------------------------
        // MENGIRIM HASIL TOOLS KEMBALI KE GEMINI
        // --------------------------------------------------

        interaction = await createInteraction({

            input: functionResults,

            previousInteractionId: interaction.id

        });

    }


    // --------------------------------------------------
    // JIKA BATAS TURN TERCAPAI
    // --------------------------------------------------

    return {

        reply:
            "Proses belum selesai. Silakan coba pertanyaan yang lebih sederhana.",

        mapActions

    };

}