const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

export const searchNominatim = async (query) => {
    try {
        const url = new URL(NOMINATIM_URL);

        url.searchParams.set("q", query);
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("addressdetails", "1");
        url.searchParams.set("limit", "10");
        url.searchParams.set("countrycodes", "id");

        const response = await fetch(url, {
        headers: {
            "User-Agent": "MedanMaps/1.0 (contact: emailkamu@gmail.com)",
            "Accept": "application/json"
        },
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        const errorDetails = await response.text();

        console.error("Nominatim Status:", response.status);
        console.error("Nominatim Details:", errorDetails);

        throw new Error(`Nominatim API Error: ${response.status}`);
    }

        const results = await response.json();

        return results.map((place) => ({
            source: "OpenStreetMap",
            osm_id: place.osm_id,
            osm_type: place.osm_type,
            place_name: place.name || place.display_name,
            address: place.display_name,
            latitude: Number(place.lat),
            longitude: Number(place.lon),
            category: place.type,
            importance: place.importance
        }));

    } catch (error) {
        console.error("Nominatim Error:", error.message);
        throw error;
    }
};