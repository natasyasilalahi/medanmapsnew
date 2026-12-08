export async function searchOverpass(latitude, longitude, radius = 1000) {
  try {
    const query = `
      [out:json][timeout:10];
      (
        node["name"](around:${radius},${latitude},${longitude});
      );
      out body 20;
    `;
    const response = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(query)}`
    });
    if (!response.ok) return [];
    const data = await response.json();
    return (data.elements || []).map((el) => ({
      place_id: `osm_${el.id}`,
      place_name: el.tags?.name || "Unnamed Place",
      latitude: el.lat,
      longitude: el.lon,
      category: el.tags?.amenity || el.tags?.shop || el.tags?.tourism || "place",
      source: "OpenStreetMap"
    }));
  } catch (error) {
    console.error("Overpass API error:", error.message);
    return [];
  }
}
